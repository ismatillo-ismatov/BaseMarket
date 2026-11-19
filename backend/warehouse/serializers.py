from django.db import transaction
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

    class Meta:
        model = StockInInvoiceItem
        fields = [
            "id",
            "variant",
            "sku_code",
            "product_title",
            "declared_quantity",
            "accepted_quantity",
            "declared_unit_cost",
        ]
        read_only_fields = ["id", "accepted_quantity"]


class StockInInvoiceSerializer(serializers.ModelSerializer):
    items = StockInInvoiceItemSerializer(many=True)

    class Meta:
        model = StockInInvoice
        fields = [
            "id",
            "invoice_number",
            "seller",
            "status",
            "warehouse_location",
            "notes",
            "expected_delivery_date",
            "accepted_at",
            "accepted_by",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "invoice_number",
            "seller",
            "status",
            "accepted_at",
            "accepted_by",
            "created_at",
            "updated_at",
        ]

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        invoice = StockInInvoice.objects.create(**validated_data)
        for item_data in items_data:
            StockInInvoiceItem.objects.create(invoice=invoice, **item_data)
        return invoice


class StockMovementSerializer(serializers.ModelSerializer):
    sku_code = serializers.CharField(source="variant.sku_code", read_only=True)
    product_title = serializers.CharField(source="variant.product.title", read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "variant",
            "sku_code",
            "product_title",
            "movement_type",
            "quantity_change",
            "stock_before",
            "stock_after",
            "invoice",
            "reference_id",
            "notes",
            "performed_by",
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


class StockInInvoiceAcceptSerializer(serializers.Serializer):
    notes = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Qabul qilish bo'yicha qo'shimcha izoh (ixtiyoriy)",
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
