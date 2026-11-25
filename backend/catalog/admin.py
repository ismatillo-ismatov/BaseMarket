from django.contrib import admin

from .models import Category, Product, ProductVariant


class ProductVariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 1


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "default_commission_rate", "external_lider_category_id", "is_active")
    search_fields = ("name", "slug")
    list_filter = ("is_active",)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "seller",
        "mxik_code",
        "base_seller_price",
        "platform_commission_rate",
        "affiliate_fee",
        "offer_price",
        "net_seller_payout",
        "final_customer_price",
        "sync_status",
    )
    search_fields = ("title", "mxik_code", "external_lider_id")
    list_filter = ("sync_status", "is_active")
    inlines = [ProductVariantInline]


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    list_display = ("sku_code", "product", "color", "size", "in_stock", "in_transit", "reserved")
    search_fields = ("sku_code", "barcode", "external_lider_sku_id")
