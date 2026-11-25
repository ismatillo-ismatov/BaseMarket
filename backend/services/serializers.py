from drf_spectacular.utils import OpenApiExample, extend_schema_serializer
from rest_framework import serializers

from .models import LiderWebhookOrder


class LiderSyncStatusResponseSerializer(serializers.Serializer):
    api_url_configured = serializers.BooleanField()
    api_key_configured = serializers.BooleanField()
    webhook_secret_configured = serializers.BooleanField()
    lider_api_url = serializers.CharField(allow_null=True)
    total_products = serializers.IntegerField()
    synced_products = serializers.IntegerField()
    pending_products = serializers.IntegerField()
    failed_products = serializers.IntegerField()
    last_synced_at = serializers.DateTimeField(allow_null=True)


class PullLiderProductsRequestSerializer(serializers.Serializer):
    force_full_sync = serializers.BooleanField(
        required=False,
        default=False,
        help_text="Barcha mahsulotlarni majburiy qayta sinxronlash",
    )


class PullLiderProductsResponseSerializer(serializers.Serializer):
    created_products = serializers.IntegerField()
    updated_products = serializers.IntegerField()
    synced_variants = serializers.IntegerField()
    total_fetched = serializers.IntegerField()


class PushLiderProductRequestSerializer(serializers.Serializer):
    include_variants = serializers.BooleanField(
        required=False,
        default=True,
        help_text="Mahsulot SKU variantlarini ham birga yuborish",
    )


class PushLiderProductResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    remote = serializers.DictField()


class PushLiderStockRequestSerializer(serializers.Serializer):
    sku_codes = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        help_text="Faqat ko'rsatilgan SKU kodlarni yuborish (bo'sh qoldirilsa barcha SKUlar yuboriladi)",
    )


class PushLiderStockResponseSerializer(serializers.Serializer):
    pushed_skus = serializers.IntegerField()
    remote = serializers.DictField()


@extend_schema_serializer(
    examples=[
        OpenApiExample(
            "Lider CRM Order Webhook Payload",
            value={
                "order_id": "LIDER-1024",
                "sku": "BM-SKU-001",
                "quantity": 1,
                "status": "CONFIRMED",
            },
            request_only=True,
        )
    ]
)
class LiderWebhookRequestSerializer(serializers.Serializer):
    order_id = serializers.CharField(
        max_length=128,
        help_text="Lider CRM buyurtma identifikatori (masalan: LIDER-1024)",
    )
    sku = serializers.CharField(
        max_length=64,
        help_text="BaseMarket SKU kodi (masalan: BM-SKU-001)",
    )
    quantity = serializers.IntegerField(
        min_value=1,
        help_text="Buyurtmadagi mahsulot miqdori (kamida 1)",
    )
    status = serializers.ChoiceField(
        choices=LiderWebhookOrder.Status.choices,
        help_text="Buyurtma holati: CONFIRMED, IN_TRANSIT, DELIVERED, RETURNED, CANCELLED",
    )

    def to_internal_value(self, data):
        if isinstance(data, dict) and isinstance(data.get("status"), str):
            data = {**data, "status": data["status"].strip().upper()}
        return super().to_internal_value(data)


class LiderWebhookResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
    order_id = serializers.CharField()
    sku = serializers.CharField()
    quantity = serializers.IntegerField()
    status = serializers.CharField()
    in_stock = serializers.IntegerField()
    reserved = serializers.IntegerField()
    in_transit = serializers.IntegerField()
    hold_balance = serializers.CharField()
    available_balance = serializers.CharField()
