from celery import shared_task

from accounts.models import StoreProfile
from catalog.models import Product, ProductVariant

from .lider_sync import LiderCRMClient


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


@shared_task(name="services.push_lider_product")
def push_lider_product_task(product_id: int) -> dict:
    product = Product.objects.prefetch_related("variants").select_related("seller").get(pk=product_id)
    client = LiderCRMClient()
    return client.push_product(product)


@shared_task(name="services.push_lider_stock")
def push_lider_stock_task(store_profile_id: int) -> dict:
    variants = ProductVariant.objects.filter(
        product__seller_id=store_profile_id
    ).select_related("product")
    client = LiderCRMClient()
    return client.push_stock_levels(variants)
