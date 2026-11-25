import logging

from celery import shared_task
from django.db import connection, transaction
import requests

from accounts.models import StoreProfile
from catalog.models import Product, ProductVariant

from .lider_sync import (
    LiderCRMClient,
    LiderCRMConfigurationError,
    LiderCRMSyncError,
)

logger = logging.getLogger(__name__)


@shared_task(
    bind=True,
    name="services.sync_variant_to_lider",
    max_retries=3,
    default_retry_delay=5,
)
def sync_variant_to_lider_task(self, variant_id: int) -> dict:
    """
    Push a single SKU variant's price, affiliate_fee, and in_stock to Lider CRM.
    Retries automatically if Lider CRM is temporarily unreachable.
    """
    variant = (
        ProductVariant.objects.select_related("product", "product__seller")
        .filter(pk=variant_id)
        .first()
    )
    if variant is None:
        logger.warning("sync_variant_to_lider_task: ProductVariant %s not found.", variant_id)
        return {"status": "skipped", "detail": f"Variant {variant_id} not found."}

    client = LiderCRMClient(timeout_seconds=5)
    try:
        result = client.sync_variant_stock(variant)
        return {"status": "synced", "sku": variant.sku_code, "remote": result}
    except LiderCRMConfigurationError as exc:
        logger.warning(
            "Lider CRM outbound sync skipped for SKU %s due to missing config: %s",
            variant.sku_code,
            exc,
        )
        return {"status": "skipped", "detail": str(exc)}
    except (LiderCRMSyncError, requests.RequestException) as exc:
        logger.error(
            "Outbound Lider CRM sync failed for variant %s (SKU=%s), scheduling retry: %s",
            variant_id,
            variant.sku_code,
            exc,
        )
        raise self.retry(exc=exc, countdown=5)


def schedule_variant_sync_on_commit(variant_id: int) -> None:
    """
    Register a transaction.on_commit callback to enqueue sync_variant_to_lider_task(variant_id).
    Catches broker errors so that local product/invoice saves never fail if Lider CRM or the broker is down.
    """
    if not variant_id:
        return

    def _enqueue() -> None:
        try:
            sync_variant_to_lider_task.delay(variant_id)
        except Exception as exc:
            logger.error(
                "Failed to enqueue sync_variant_to_lider_task for variant %s: %s",
                variant_id,
                exc,
            )

    transaction.on_commit(_enqueue)


def schedule_product_sync_on_commit(product_id: int) -> None:
    """Schedule outbound Lider CRM stock/price sync for all variants of a product on commit."""
    if not product_id:
        return
    variant_ids = list(
        ProductVariant.objects.filter(product_id=product_id).values_list("id", flat=True)
    )
    for vid in variant_ids:
        schedule_variant_sync_on_commit(vid)


@shared_task(name="services.pull_lider_products")
def pull_lider_products_task(store_profile_id: int) -> dict:
    store = StoreProfile.objects.get(pk=store_profile_id)
    client = LiderCRMClient()
    summary = client.pull_and_sync_products(store)
    return {
        "created_products": summary.created_products,
        "updated_products": summary.updated_products,
        "synced_variants": summary.synced_variants,
        "total_fetched": summary.total_fetched,
    }


@shared_task(
    bind=True,
    name="services.push_lider_product",
    max_retries=3,
    default_retry_delay=5,
)
def push_lider_product_task(self, product_id: int) -> dict:
    product = Product.objects.prefetch_related("variants").select_related("seller").get(pk=product_id)
    client = LiderCRMClient(timeout_seconds=5)
    try:
        return client.push_product(product)
    except (LiderCRMSyncError, requests.RequestException) as exc:
        logger.error("Failed pushing product %s to Lider CRM, retrying: %s", product_id, exc)
        raise self.retry(exc=exc, countdown=5)


@shared_task(
    bind=True,
    name="services.push_lider_stock",
    max_retries=3,
    default_retry_delay=5,
)
def push_lider_stock_task(self, store_profile_id: int) -> dict:
    variants = ProductVariant.objects.filter(
        product__seller_id=store_profile_id
    ).select_related("product")
    client = LiderCRMClient(timeout_seconds=5)
    try:
        return client.push_stock_levels(variants)
    except (LiderCRMSyncError, requests.RequestException) as exc:
        logger.error("Failed pushing stock for seller %s to Lider CRM, retrying: %s", store_profile_id, exc)
        raise self.retry(exc=exc, countdown=5)
