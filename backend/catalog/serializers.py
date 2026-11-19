from decimal import Decimal
from django.db import transaction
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
    product_title = serializers.CharField(source="product.title", read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "product",
            "product_title",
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
        read_only_fields = [
            "id",
            "product_title",
            "sellable_stock",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {
            "product": {"required": False},
            "sku_code": {"required": False, "allow_blank": True, "validators": []},
        }

    def validate_sku_code(self, value: str) -> str:
        cleaned = (value or "").strip()
        if cleaned:
            qs = ProductVariant.objects.filter(sku_code=cleaned)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    "Ushbu SKU kodi bazada allaqachon mavjud."
                )
        return cleaned

    def validate(self, attrs):
        if self.parent is None and self.instance is None and not attrs.get("product"):
            raise serializers.ValidationError(
                {"product": "Mahsulot (product) ko'rsatilishi shart."}
            )
        return attrs


class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, required=False)
    category_name = serializers.CharField(source="category.name", read_only=True)
    cost_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )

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
            "cost_price",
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
            "base_seller_price": {"required": False},
            "platform_commission_rate": {"required": False, "allow_null": True},
            "category": {"required": False, "allow_null": True},
        }

    def validate(self, attrs):
        cost_price = attrs.pop("cost_price", None)
        base_seller_price = attrs.get("base_seller_price")
        if base_seller_price is None:
            if cost_price is not None:
                attrs["base_seller_price"] = cost_price
            elif self.instance is None:
                raise serializers.ValidationError(
                    {
                        "cost_price": "Tan narxi (cost_price / base_seller_price) kiritilishi shart."
                    }
                )

        variants = attrs.get("variants")
        if variants:
            seen_skus: set[str] = set()
            for variant in variants:
                sku = (variant.get("sku_code") or "").strip()
                if sku:
                    if sku in seen_skus:
                        raise serializers.ValidationError(
                            {"variants": f"Takroriy SKU kodi kiritildi: {sku}"}
                        )
                    seen_skus.add(sku)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        variants_data = validated_data.pop("variants", [])
        product = Product.objects.create(**validated_data)
        for variant_data in variants_data:
            variant_data.pop("product", None)
            ProductVariant.objects.create(product=product, **variant_data)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        variants_data = validated_data.pop("variants", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if variants_data is not None:
            for variant_data in variants_data:
                variant_data.pop("product", None)
                sku_code = (variant_data.get("sku_code") or "").strip()
                if sku_code:
                    ProductVariant.objects.update_or_create(
                        product=instance,
                        sku_code=sku_code,
                        defaults=variant_data,
                    )
                else:
                    ProductVariant.objects.create(product=instance, **variant_data)
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["cost_price"] = data.get("base_seller_price")
        return data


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
