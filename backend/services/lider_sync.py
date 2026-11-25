"""
Lider_crm Synchronization Client for BaseMarket.

Reads API URL and API key strictly from Django settings (populated via os.getenv).
Never hardcodes credentials.
"""

from dataclasses import dataclass
from decimal import Decimal
import hashlib
import hmac
import logging
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone
import httpx
import requests

from accounts.models import StoreProfile
from catalog.models import Category, Product, ProductVariant

logger = logging.getLogger(__name__)


class LiderCRMConfigurationError(RuntimeError):
    """Raised when Lider_crm environment configuration is missing or invalid."""


class LiderCRMSyncError(RuntimeError):
    """Raised when an upstream HTTP call to Lider_crm fails."""


@dataclass
class SyncSummary:
    created_products: int = 0
    updated_products: int = 0
    synced_variants: int = 0
    total_fetched: int = 0


def _decimal_to_number(value: Decimal | int | float | str | None) -> int | float:
    """Convert Decimal UZS values to integer if whole, otherwise float."""
    dec = Decimal(str(value or "0"))
    if dec == dec.to_integral_value():
        return int(dec)
    return float(dec)


def build_outbound_stock_payload(variant: ProductVariant) -> dict[str, Any]:
    """
    Build the exact Outbound Stock Sync JSON contract required by Lider CRM:
    {
      "external_product_id": 12,
      "product_name": "Mahsulot nomi",
      "sku": "BM-SKU-001",
      "price": 280000,
      "affiliate_fee": 30000,
      "in_stock": 50
    }
    where price = base_price + affiliate_fee.
    """
    product = variant.product
    base_price = Decimal(str(product.base_seller_price or "0"))
    affiliate_fee = Decimal(str(product.affiliate_fee or product.offer_price or "0"))
    selling_price = base_price + affiliate_fee
    return {
        "external_product_id": int(product.pk),
        "product_name": product.title,
        "sku": variant.sku_code,
        "price": _decimal_to_number(selling_price),
        "affiliate_fee": _decimal_to_number(affiliate_fee),
        "in_stock": int(variant.in_stock),
    }


class LiderCRMClient:
    """HTTP client and domain mapper for bidirectional BaseMarket <-> Lider_crm sync."""

    def __init__(
        self,
        api_url: str | None = None,
        api_key: str | None = None,
        webhook_secret: str | None = None,
        timeout_seconds: int | None = None,
    ) -> None:
        self.api_url = (api_url if api_url is not None else settings.LIDER_CRM_API_URL).strip()
        self.api_key = (api_key if api_key is not None else settings.LIDER_CRM_API_KEY).strip()
        self.webhook_secret = (
            webhook_secret
            if webhook_secret is not None
            else (getattr(settings, "LIDER_CRM_WEBHOOK_SECRET", "") or self.api_key)
        )
        self.timeout_seconds = (
            timeout_seconds if timeout_seconds is not None else getattr(settings, "LIDER_CRM_TIMEOUT_SECONDS", 5)
        )

    def validate_credentials(self) -> None:
        if not self.api_url:
            raise LiderCRMConfigurationError("LIDER_CRM_API_URL is not configured in environment.")
        if not self.api_key:
            raise LiderCRMConfigurationError("LIDER_CRM_API_KEY is not configured in environment.")

    def _build_headers(self) -> dict[str, str]:
        self.validate_credentials()
        return {
            "X-Webhook-Secret": self.api_key,
            "Authorization": f"Bearer {self.api_key}",
            "X-API-Key": self.api_key,
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

    def _build_outbound_webhook_headers(self) -> dict[str, str]:
        self.validate_credentials()
        return {
            "X-Webhook-Secret": self.api_key,
            "Content-Type": "application/json",
        }

    def sync_variant_stock(self, variant: ProductVariant) -> dict[str, Any]:
        """
        Send POST request to settings.LIDER_CRM_API_URL with X-Webhook-Secret header,
        timeout=5, and the Outbound Stock Sync JSON payload for a single SKU variant.
        """
        headers = self._build_outbound_webhook_headers()
        payload = build_outbound_stock_payload(variant)
        try:
            response = requests.post(
                self.api_url,
                json=payload,
                headers=headers,
                timeout=5,
            )
            response.raise_for_status()
            try:
                result = response.json() if response.content else {"status": "ok"}
            except ValueError:
                result = {"status": "ok", "status_code": response.status_code}
        except requests.RequestException as exc:
            Product.objects.filter(pk=variant.product_id).update(
                sync_status=Product.SyncStatus.FAILED,
                updated_at=timezone.now(),
            )
            logger.exception(
                "Failed outbound stock sync to Lider CRM for SKU %s (product=%s): %s",
                variant.sku_code,
                variant.product_id,
                exc,
            )
            raise LiderCRMSyncError(f"Failed syncing SKU {variant.sku_code} to Lider_crm: {exc}") from exc

        now = timezone.now()
        update_kwargs: dict[str, Any] = {
            "sync_status": Product.SyncStatus.SYNCED,
            "last_synced_at": now,
            "updated_at": now,
        }
        if isinstance(result, dict):
            remote_id = result.get("id") or result.get("external_id") or result.get("product_id")
            if remote_id and not variant.product.external_lider_id:
                update_kwargs["external_lider_id"] = str(remote_id)

        Product.objects.filter(pk=variant.product_id).update(**update_kwargs)
        return result if isinstance(result, dict) else {"result": result}

    def fetch_products(
        self,
        seller_external_id: str | None = None,
        page: int = 1,
        limit: int = 100,
    ) -> dict[str, Any]:
        """Fetch existing products from Lider_crm API."""
        headers = self._build_headers()
        params: dict[str, Any] = {"page": page, "limit": limit}
        if seller_external_id:
            params["seller_id"] = seller_external_id

        base_url = self.api_url.rstrip("/")
        url = base_url if base_url.endswith("/products") else f"{base_url}/api/v1/products"
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.get(url, headers=headers, params=params)
                response.raise_for_status()
                return response.json()
        except httpx.HTTPError as exc:
            logger.exception("Failed fetching products from Lider_crm: %s", exc)
            raise LiderCRMSyncError(f"Failed fetching products from Lider_crm: {exc}") from exc

    @transaction.atomic
    def pull_and_sync_products(self, store_profile: StoreProfile) -> SyncSummary:
        """Pull products from Lider_crm and upsert into BaseMarket Catalog."""
        summary = SyncSummary()
        page = 1
        while True:
            payload = self.fetch_products(
                seller_external_id=store_profile.external_lider_seller_id,
                page=page,
                limit=100,
            )
            items = payload.get("results") or payload.get("items") or payload.get("data") or []
            if not isinstance(items, list) or not items:
                break

            summary.total_fetched += len(items)
            for item in items:
                ext_id = str(item.get("id") or item.get("external_id") or "")
                if not ext_id:
                    continue

                category = None
                ext_cat = item.get("category")
                if isinstance(ext_cat, dict) and ext_cat.get("name"):
                    category, _ = Category.objects.get_or_create(
                        external_lider_category_id=str(ext_cat.get("id") or ""),
                        defaults={"name": ext_cat["name"][:150]},
                    )

                mxik_raw = str(item.get("mxik_code") or "").strip()
                mxik_code = mxik_raw if len(mxik_raw) == 17 and mxik_raw.isdigit() else "00000000000000000"

                defaults = {
                    "seller": store_profile,
                    "category": category,
                    "title": str(item.get("title") or item.get("name") or "Untitled Product")[:255],
                    "description": str(item.get("description") or ""),
                    "mxik_code": mxik_code,
                    "base_seller_price": Decimal(str(item.get("base_seller_price") or item.get("price") or "0.00")),
                    "offer_price": Decimal(str(item.get("offer_price") or item.get("affiliate_fee") or "0.00")),
                    "affiliate_fee": Decimal(str(item.get("affiliate_fee") or item.get("offer_price") or "0.00")),
                    "sync_status": Product.SyncStatus.SYNCED,
                    "last_synced_at": timezone.now(),
                    "is_active": bool(item.get("is_active", True)),
                }

                product = Product.objects.filter(
                    seller=store_profile,
                    external_lider_id=ext_id,
                ).first()
                created = product is None
                if created:
                    product = Product(
                        seller=store_profile,
                        external_lider_id=ext_id,
                        **defaults,
                    )
                else:
                    for k, v in defaults.items():
                        setattr(product, k, v)
                product._skip_outbound_sync = True  # type: ignore[attr-defined]
                product.save()

                if created:
                    summary.created_products += 1
                else:
                    summary.updated_products += 1

                variants = item.get("variants") or item.get("skus") or []
                for var_data in variants:
                    sku_ext_id = str(var_data.get("id") or var_data.get("sku_id") or "")
                    sku_code = str(var_data.get("sku_code") or var_data.get("sku") or "").strip()
                    lookup = (
                        {"product": product, "external_lider_sku_id": sku_ext_id}
                        if sku_ext_id
                        else {"product": product, "sku_code": sku_code}
                    )
                    variant_obj = ProductVariant.objects.filter(**lookup).first()
                    var_defaults = {
                        "sku_code": sku_code,
                        "color": str(var_data.get("color") or "")[:64],
                        "size": str(var_data.get("size") or "")[:64],
                        "barcode": str(var_data.get("barcode") or "")[:64],
                        "in_stock": max(0, int(var_data.get("in_stock") or 0)),
                        "in_transit": max(0, int(var_data.get("in_transit") or 0)),
                        "reserved": max(0, int(var_data.get("reserved") or 0)),
                        "external_lider_sku_id": sku_ext_id or None,
                    }
                    if variant_obj is None:
                        variant_obj = ProductVariant(product=product, **var_defaults)
                    else:
                        for k, v in var_defaults.items():
                            setattr(variant_obj, k, v)
                    variant_obj._skip_outbound_sync = True  # type: ignore[attr-defined]
                    variant_obj.save()
                    summary.synced_variants += 1

            has_next = bool(payload.get("next"))
            if not has_next:
                break
            page += 1

        return summary

    def push_product(self, product: Product) -> dict[str, Any]:
        """Push a BaseMarket Product and its SKU variants to Lider_crm using the outbound stock sync contract."""
        variants = list(product.variants.select_related("product"))
        results = [self.sync_variant_stock(variant) for variant in variants]
        return {"synced_skus": len(results), "results": results}

    def push_stock_levels(self, variants) -> dict[str, Any]:
        """Push current inventory stock levels for each variant to Lider_crm."""
        variant_list = list(variants)
        results = [self.sync_variant_stock(variant) for variant in variant_list]
        return {"synced_skus": len(results), "results": results}

    def verify_webhook_secret(self, provided_secret: str | None) -> bool:
        """Verify X-Webhook-Secret header against settings.LIDER_CRM_API_KEY."""
        expected = (self.api_key or "").strip()
        provided = (provided_secret or "").strip()
        if not expected or not provided:
            return False
        return hmac.compare_digest(expected, provided)

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        """Verify HMAC-SHA256 webhook signature or direct secret comparison."""
        if not signature_header:
            return False
        if self.verify_webhook_secret(signature_header):
            return True
        if not self.webhook_secret:
            return False
        provided = signature_header.removeprefix("sha256=").strip()
        expected = hmac.new(
            key=self.webhook_secret.encode("utf-8"),
            msg=raw_body,
            digestmod=hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, provided)
