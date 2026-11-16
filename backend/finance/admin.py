from django.contrib import admin

from .models import BalanceTransaction, PayoutRequest, SellerBalance


@admin.register(SellerBalance)
class SellerBalanceAdmin(admin.ModelAdmin):
    list_display = ("seller", "available_balance", "hold_balance", "total_earned", "total_withdrawn", "updated_at")
    search_fields = ("seller__store_name",)


@admin.register(BalanceTransaction)
class BalanceTransactionAdmin(admin.ModelAdmin):
    list_display = ("balance", "transaction_type", "bucket", "amount", "reference_order_id", "created_at")
    list_filter = ("transaction_type", "bucket")
    search_fields = ("reference_order_id", "description")


@admin.register(PayoutRequest)
class PayoutRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "seller", "amount", "recipient_name", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("seller__store_name", "recipient_name", "destination_card_or_iban")
