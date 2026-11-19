from rest_framework import serializers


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


class LiderWebhookRequestSerializer(serializers.Serializer):
    event = serializers.CharField(
        help_text="Webhook hodisa turi (masalan: order.status_changed, stock.adjusted)"
    )
    data = serializers.DictField(
        required=False,
        default=dict,
        help_text="Hodisa tafsilotlari (JSON obyekt)",
    )


class LiderWebhookResponseSerializer(serializers.Serializer):
    received = serializers.BooleanField()
    event = serializers.CharField()
