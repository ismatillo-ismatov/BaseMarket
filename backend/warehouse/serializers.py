from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import (
    DeficitForecast,
    StockInInvoice,
    StockInInvoiceItem,
    StockMovement,
)


class StockInInvoiceItemSerializer(serializers.ModelSerializer):
    sku_code = serializers.CharField(source="variant.sku_code", read_only=True)
    product_title = serializers.CharField(source="variant.product.title", read_only=True)
    quantity = serializers.IntegerField(min_value=1, required=False)

    class Meta:
        model = StockInInvoiceItem
        fields = [
            "id",
            "variant",
            "sku_code",
            "product_title",
            "declared_quantity",
            "quantity",
            "accepted_quantity",
            "declared_unit_cost",
        ]
        read_only_fields = ["id", "accepted_quantity"]
        extra_kwargs = {
            "declared_quantity": {"required": False, "min_value": 1},
        }

    def validate(self, attrs):
        quantity = attrs.pop("quantity", None)
        declared_quantity = attrs.get("declared_quantity")
        if declared_quantity is None:
            if quantity is not None:
                attrs["declared_quantity"] = quantity
            else:
                raise serializers.ValidationError(
                    {
                        "quantity": "Miqdor (quantity / declared_quantity) kiritilishi shart."
                    }
                )
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["quantity"] = data.get("declared_quantity")
        return data


class StockInInvoiceSerializer(serializers.ModelSerializer):
    items = StockInInvoiceItemSerializer(many=True)
    seller_store_name = serializers.CharField(
        source="seller.store_name", read_only=True
    )
    seller_username = serializers.CharField(
        source="seller.user.username", read_only=True
    )
    accepted_by_username = serializers.CharField(
        source="accepted_by.username", read_only=True, default=None
    )

    class Meta:
        model = StockInInvoice
        fields = [
            "id",
            "invoice_number",
            "seller",
            "seller_store_name",
            "seller_username",
            "status",
            "warehouse_location",
            "notes",
            "expected_delivery_date",
            "accepted_at",
            "accepted_by",
            "accepted_by_username",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "invoice_number",
            "seller",
            "seller_store_name",
            "seller_username",
            "status",
            "accepted_at",
            "accepted_by",
            "accepted_by_username",
            "created_at",
            "updated_at",
        ]

    def to_internal_value(self, data):
        if isinstance(data, dict):
            mutable = dict(data)
            if mutable.get("expected_delivery_date") == "":
                mutable["expected_delivery_date"] = None
            if "items" not in mutable and "variant" in mutable:
                qty = (
                    mutable.get("quantity")
                    if mutable.get("quantity") is not None
                    else mutable.get("declared_quantity")
                )
                mutable["items"] = [
                    {
                        "variant": mutable["variant"],
                        "quantity": qty,
                    }
                ]
            data = mutable
        return super().to_internal_value(data)

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError(
                "Kamida bitta SKU va miqdor kiritilishi shart."
            )
        return value

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        if not validated_data.get("expected_delivery_date"):
            validated_data["expected_delivery_date"] = timezone.localdate()
        validated_data.setdefault("status", StockInInvoice.Status.SUBMITTED)
        invoice = StockInInvoice.objects.create(**validated_data)
        merged_items: dict[int, dict] = {}
        for item_data in items_data:
            item_data.pop("quantity", None)
            variant = item_data["variant"]
            if variant.pk in merged_items:
                merged_items[variant.pk]["declared_quantity"] += item_data[
                    "declared_quantity"
                ]
            else:
                merged_items[variant.pk] = dict(item_data)
        for item_payload in merged_items.values():
            StockInInvoiceItem.objects.create(invoice=invoice, **item_payload)
        return invoice


class StockMovementSerializer(serializers.ModelSerializer):
    product = serializers.IntegerField(source="variant.product_id", read_only=True)
    sku_code = serializers.CharField(source="variant.sku_code", read_only=True)
    product_title = serializers.CharField(source="variant.product.title", read_only=True)
    seller_store_name = serializers.CharField(
        source="variant.product.seller.store_name", read_only=True
    )
    performed_by_username = serializers.CharField(
        source="performed_by.username", read_only=True, default=None
    )

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "product",
            "variant",
            "sku_code",
            "product_title",
            "seller_store_name",
            "movement_type",
            "quantity_change",
            "stock_before",
            "stock_after",
            "invoice",
            "reference_id",
            "notes",
            "performed_by",
            "performed_by_username",
            "created_at",
        ]
        read_only_fields = fields


class DeficitForecastSerializer(serializers.ModelSerializer):
    sku_code = serializers.CharField(source="variant.sku_code", read_only=True)
    product_title = serializers.CharField(source="variant.product.title", read_only=True)
    in_stock = serializers.IntegerField(source="variant.in_stock", read_only=True)
    in_transit = serializers.IntegerField(source="variant.in_transit", read_only=True)
    reserved = serializers.IntegerField(source="variant.reserved", read_only=True)
    sellable_stock = serializers.IntegerField(source="variant.sellable_stock", read_only=True)

    class Meta:
        model = DeficitForecast
        fields = [
            "id",
            "variant",
            "sku_code",
            "product_title",
            "in_stock",
            "in_transit",
            "reserved",
            "sellable_stock",
            "average_daily_sales",
            "days_until_stockout",
            "recommended_restock_quantity",
            "target_coverage_days",
            "risk_level",
            "last_calculated_at",
        ]
        read_only_fields = [
            "id",
            "days_until_stockout",
            "recommended_restock_quantity",
            "risk_level",
            "last_calculated_at",
        ]


class StockInInvoiceAcceptItemInputSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    item_id = serializers.IntegerField(required=False)
    variant = serializers.IntegerField(required=False)
    accepted_quantity = serializers.IntegerField(min_value=0)


class StockInInvoiceAcceptSerializer(serializers.Serializer):
    notes = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Qabul qilish bo'yicha qo'shimcha izoh (ixtiyoriy)",
    )
    accepted_quantity = serializers.IntegerField(
        required=False,
        min_value=0,
        help_text="Umumiy qabul qilingan miqdor (ixtiyoriy)",
    )
    items = StockInInvoiceAcceptItemInputSerializer(
        many=True,
        required=False,
        help_text="Har bir StockInInvoiceItem uchun accepted_quantity ro'yxati",
    )
    accepted_quantities = serializers.DictField(
        child=serializers.IntegerField(min_value=0),
        required=False,
        help_text="Item ID -> accepted_quantity lug'ati (ixtiyoriy)",
    )


class StockInInvoiceRejectSerializer(serializers.Serializer):
    notes = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Rad etish sababi yoki izoh (ixtiyoriy)",
    )
    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Rad etish sababi (ixtiyoriy)",
    )


class DeficitForecastRecalculateSerializer(serializers.Serializer):
    target_coverage_days = serializers.IntegerField(
        required=False,
        min_value=1,
        help_text="Maqsadli zaxira kunlari (ixtiyoriy, masalan: 30)",
    )
    average_daily_sales = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        help_text="O'rtacha kunlik sotuv miqdori (ixtiyoriy)",
    )
