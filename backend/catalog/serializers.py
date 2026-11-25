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
    seller_store_name = serializers.CharField(
        source="seller.store_name", read_only=True
    )
    seller_username = serializers.CharField(
        source="seller.user.username", read_only=True
    )
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_commission_rate = serializers.DecimalField(
        source="category.default_commission_rate",
        max_digits=5,
        decimal_places=2,
        read_only=True,
        default=None,
    )
    base_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )
    cost_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )
    targetolog_bonus = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )
    platform_commission_amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    net_seller_percentage = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        read_only=True,
    )
    direct_customer_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "seller",
            "seller_store_name",
            "seller_username",
            "category",
            "category_name",
            "category_commission_rate",
            "title",
            "description",
            "mxik_code",
            "external_lider_id",
            "base_seller_price",
            "base_price",
            "cost_price",
            "platform_commission_rate",
            "platform_commission_amount",
            "offer_price",
            "affiliate_fee",
            "targetolog_bonus",
            "net_seller_payout",
            "net_seller_percentage",
            "direct_customer_price",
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
            "category_name",
            "category_commission_rate",
            "platform_commission_amount",
            "net_seller_payout",
            "net_seller_percentage",
            "direct_customer_price",
            "final_customer_price",
            "sync_status",
            "last_synced_at",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {
            "base_seller_price": {"required": False},
            "offer_price": {"required": False},
            "affiliate_fee": {"required": False},
            "platform_commission_rate": {"required": False, "allow_null": True},
            "category": {"required": False, "allow_null": True},
        }

    def validate(self, attrs):
        base_price = attrs.pop("base_price", None)
        cost_price = attrs.pop("cost_price", None)
        targetolog_bonus = attrs.pop("targetolog_bonus", None)

        base_seller_price = attrs.get("base_seller_price")
        if base_seller_price is None:
            if base_price is not None:
                attrs["base_seller_price"] = base_price
            elif cost_price is not None:
                attrs["base_seller_price"] = cost_price
            elif self.instance is None:
                raise serializers.ValidationError(
                    {
                        "base_seller_price": "Asosiy sotuv narxi (base_seller_price / base_price) kiritilishi shart."
                    }
                )

        # Synchronize affiliate_fee, targetolog_bonus, and offer_price
        if "affiliate_fee" in attrs:
            fee_val = attrs["affiliate_fee"]
            attrs["offer_price"] = fee_val
        elif targetolog_bonus is not None:
            attrs["affiliate_fee"] = targetolog_bonus
            attrs["offer_price"] = targetolog_bonus
        elif "offer_price" in attrs:
            attrs["affiliate_fee"] = attrs["offer_price"]

        # When category or price is updated without an explicit platform_commission_rate,
        # allow recalculate_pricing() to derive the rate from category or price tier.
        if "platform_commission_rate" not in attrs:
            if "category" in attrs or "base_seller_price" in attrs:
                attrs["platform_commission_rate"] = None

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
                sku_code = (variant.get("sku_code") or "").strip() if (variant := variant_data) else ""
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
        data["base_price"] = data.get("base_seller_price")
        data["targetolog_bonus"] = data.get("affiliate_fee")
        return data


class PriceCalculationRequestSerializer(serializers.Serializer):
    base_seller_price = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False
    )
    base_price = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False
    )
    offer_price = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False
    )
    affiliate_fee = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False
    )
    targetolog_bonus = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, required=False
    )
    category = serializers.IntegerField(required=False, allow_null=True)
    platform_commission_rate = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=0,
        max_value=100,
        required=False,
        allow_null=True,
    )

    def validate(self, attrs):
        base = attrs.get("base_seller_price")
        if base is None:
            base = attrs.get("base_price")
        if base is None:
            base = Decimal("0.00")
        attrs["base_seller_price"] = base

        fee = attrs.get("affiliate_fee")
        if fee is None:
            fee = attrs.get("targetolog_bonus")
        if fee is None:
            fee = attrs.get("offer_price", Decimal("0.00"))
        attrs["affiliate_fee"] = fee
        attrs["offer_price"] = fee
        return attrs


class PriceCalculationResponseSerializer(serializers.Serializer):
    base_seller_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    base_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    platform_commission_rate = serializers.DecimalField(max_digits=5, decimal_places=2)
    platform_commission_amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    net_seller_payout = serializers.DecimalField(max_digits=14, decimal_places=2)
    net_seller_percentage = serializers.DecimalField(max_digits=5, decimal_places=2)
    offer_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    affiliate_fee = serializers.DecimalField(max_digits=14, decimal_places=2)
    targetolog_bonus = serializers.DecimalField(max_digits=14, decimal_places=2)
    direct_customer_price = serializers.DecimalField(max_digits=14, decimal_places=2)
    final_customer_price = serializers.DecimalField(max_digits=14, decimal_places=2)
