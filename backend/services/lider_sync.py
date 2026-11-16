"""
Lider_crm Synchronization Client for BaseMarket.

Reads API URL, API key, and webhook secret strictly from Django settings
(which are populated from environment variables). Never hardcodes credentials.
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


class LiderCRMClient:
    """HTTP client and domain mapper for bidirectional BaseMarket <-> Lider_crm sync."""

    def __init__(
        self,
        api_url: str | None = None,
        api_key: str | None = None,
        webhook_secret: str | None = None,
        timeout_seconds: int | None = None,
    ) -> None:
        self.api_url = (api_url if api_url is not None else settings.LIDER_CRM_API_URL).rstrip("/")
        self.api_key = api_key if api_key is not None else settings.LIDER_CRM_API_KEY
        self.webhook_secret = (
            webhook_secret if webhook_secret is not None else settings.LIDER_CRM_WEBHOOK_SECRET
        )
        self.timeout_seconds = (
            timeout_seconds if timeout_seconds is not None else settings.LIDER_CRM_TIMEOUT_SECONDS
        )

    def validate_credentials(self) -> None:
        if not self.api_url:
            raise LiderCRMConfigurationError("LIDER_CRM_API_URL is not configured in environment.")
        if not self.api_key:
            raise LiderCRMConfigurationError("LIDER_CRM_API_KEY is not configured in environment.")

    def _build_headers(self) -> dict[str, str]:
        self.validate_credentials()
        return {
            "Authorization": f"Bearer {self.api_key}",
            "X-API-Key": self.api_key,
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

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

        url = f"{self.api_url}/api/v1/products"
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
                    "offer_price": Decimal(str(item.get("offer_price") or "0.00")),
                    "sync_status": Product.SyncStatus.SYNCED,
                    "last_synced_at": timezone.now(),
                    "is_active": bool(item.get("is_active", True)),
                }

                product, created = Product.objects.update_or_create(
                    seller=store_profile,
                    external_lider_id=ext_id,
                    defaults=defaults,
                )
                if created:
                    summary.created_products += 1
                else:
                    summary.updated_products += 1

                variants = item.get("variants") or item.get("skus") or []
                for var_data in variants:
                    sku_ext_id = str(var_data.get("id") or var_data.get("sku_id") or "")
                    sku_code = str(var_data.get("sku_code") or "").strip()
                    lookup = (
                        {"product": product, "external_lider_sku_id": sku_ext_id}
                        if sku_ext_id
                        else {"product": product, "sku_code": sku_code}
                    )
                    ProductVariant.objects.update_or_create(
                        **lookup,
                        defaults={
                            "sku_code": sku_code,
                            "color": str(var_data.get("color") or "")[:64],
                            "size": str(var_data.get("size") or "")[:64],
                            "barcode": str(var_data.get("barcode") or "")[:64],
                            "in_stock": max(0, int(var_data.get("in_stock") or 0)),
                            "in_transit": max(0, int(var_data.get("in_transit") or 0)),
                            "reserved": max(0, int(var_data.get("reserved") or 0)),
                            "external_lider_sku_id": sku_ext_id or None,
                        },
                    )
                    summary.synced_variants += 1

            has_next = bool(payload.get("next"))
            if not has_next:
                break
            page += 1

        return summary

    def push_product(self, product: Product) -> dict[str, Any]:
        """Push a BaseMarket Product and its SKU variants to Lider_crm."""
        headers = self._build_headers()
        payload = {
            "external_basemarket_id": product.pk,
            "seller_external_id": product.seller.external_lider_seller_id,
            "title": product.title,
            "description": product.description,
            "mxik_code": product.mxik_code,
            "base_seller_price": str(product.base_seller_price),
            "platform_commission_rate": str(product.platform_commission_rate),
            "offer_price": str(product.offer_price),
            "final_customer_price": str(product.final_customer_price),
            "is_active": product.is_active,
            "variants": [
                {
                    "sku_code": variant.sku_code,
                    "external_lider_sku_id": variant.external_lider_sku_id,
                    "color": variant.color,
                    "size": variant.size,
                    "barcode": variant.barcode,
                    "in_stock": variant.in_stock,
                    "in_transit": variant.in_transit,
                    "reserved": variant.reserved,
                }
                for variant in product.variants.all()
            ],
        }

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                if product.external_lider_id:
                    url = f"{self.api_url}/api/v1/products/{product.external_lider_id}"
                    response = client.put(url, headers=headers, json=payload)
                else:
                    url = f"{self.api_url}/api/v1/products"
                    response = client.post(url, headers=headers, json=payload)
                response.raise_for_status()
                result = response.json()
        except httpx.HTTPError as exc:
            product.sync_status = Product.SyncStatus.FAILED
            product.save(update_fields=["sync_status", "updated_at"])
            logger.exception("Failed pushing product %s to Lider_crm: %s", product.pk, exc)
            raise LiderCRMSyncError(f"Failed pushing product to Lider_crm: {exc}") from exc

        remote_id = result.get("id") or result.get("external_id")
        if remote_id:
            product.external_lider_id = str(remote_id)
        product.sync_status = Product.SyncStatus.SYNCED
        product.last_synced_at = timezone.now()
        product.save(
            update_fields=[
                "external_lider_id",
                "sync_status",
                "last_synced_at",
                "updated_at",
            ]
        )

        # Map any returned SKU IDs back to variants
        remote_variants = result.get("variants") or []
        if isinstance(remote_variants, list):
            for rv in remote_variants:
                sku_code = rv.get("sku_code")
                ext_sku_id = rv.get("id") or rv.get("external_lider_sku_id")
                if sku_code and ext_sku_id:
                    ProductVariant.objects.filter(
                        product=product, sku_code=sku_code
                    ).update(external_lider_sku_id=str(ext_sku_id))

        return result

    def push_stock_levels(self, variants) -> dict[str, Any]:
        """Bulk push current inventory stock levels (in_stock, in_transit, reserved) to Lider_crm."""
        headers = self._build_headers()
        items = [
            {
                "sku_code": variant.sku_code,
                "external_lider_sku_id": variant.external_lider_sku_id,
                "external_lider_product_id": variant.product.external_lider_id,
                "in_stock": variant.in_stock,
                "in_transit": variant.in_transit,
                "reserved": variant.reserved,
                "sellable_stock": variant.sellable_stock,
            }
            for variant in variants
        ]
        url = f"{self.api_url}/api/v1/inventory/bulk-sync"
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.post(url, headers=headers, json={"items": items})
                response.raise_for_status()
                return response.json()
        except httpx.HTTPError as exc:
            logger.exception("Failed pushing stock levels to Lider_crm: %s", exc)
            raise LiderCRMSyncError(f"Failed pushing stock levels to Lider_crm: {exc}") from exc

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        """Verify HMAC-SHA256 webhook signature using LIDER_CRM_WEBHOOK_SECRET."""
        if not self.webhook_secret or not signature_header:
            return False
        provided = signature_header.removeprefix("sha256=").strip()
        expected = hmac.new(
            key=self.webhook_secret.encode("utf-8"),
            msg=raw_body,
            digestmod=hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, provided)
