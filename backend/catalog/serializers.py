from rest_framework import serializers

from .models import Category, Product, ProductVariant


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "parent",
            "default_commission_rate",
            "external_lider_category_id",
            "is_active",
        ]
        read_only_fields = ["id", "slug"]


class ProductVariantSerializer(serializers.ModelSerializer):
    sellable_stock = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "product",
            "sku_code",
            "color",
            "size",
            "barcode",
            "in_stock",
            "in_transit",
            "reserved",
            "sellable_stock",
            "external_lider_sku_id",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "sellable_stock", "created_at", "updated_at"]
        extra_kwargs = {
            "sku_code": {"required": False, "allow_blank": True},
        }


class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "seller",
            "category",
            "category_name",
            "title",
            "description",
            "mxik_code",
            "external_lider_id",
            "base_seller_price",
            "platform_commission_rate",
            "offer_price",
            "net_seller_payout",
            "final_customer_price",
            "sync_status",
            "last_synced_at",
            "is_active",
            "variants",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "seller",
            "net_seller_payout",
            "final_customer_price",
            "sync_status",
            "last_synced_at",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {
            "platform_commission_rate": {"required": False, "allow_null": True},
        }


class PriceCalculationRequestSerializer(serializers.Serializer):
    base_seller_price = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    offer_price = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, default=0
    )
    platform_commission_rate = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=0,
        max_value=100,
        required=False,
        allow_null=True,
    )


class PriceCalculationResponseSerializer(serializers.Serializer):
    base_seller_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    platform_commission_rate = serializers.DecimalField(max_digits=5, decimal_places=2)
    platform_commission_amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    net_seller_payout = serializers.DecimalField(max_digits=14, decimal_places=2)
    offer_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    final_customer_price = serializers.DecimalField(max_digits=14, decimal_places=2)
