from django.contrib import admin

from .models import (
    DeficitForecast,
    StockInInvoice,
    StockInInvoiceItem,
    StockMovement,
)


class StockInInvoiceItemInline(admin.TabularInline):
    model = StockInInvoiceItem
    extra = 1


@admin.register(StockInInvoice)
class StockInInvoiceAdmin(admin.ModelAdmin):
    list_display = ("invoice_number", "seller", "status", "warehouse_location", "expected_delivery_date", "created_at")
    search_fields = ("invoice_number", "seller__store_name")
    list_filter = ("status", "warehouse_location")
    inlines = [StockInInvoiceItemInline]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ("variant", "movement_type", "quantity_change", "stock_before", "stock_after", "reference_id", "created_at")
    search_fields = ("variant__sku_code", "reference_id")
    list_filter = ("movement_type",)


@admin.register(DeficitForecast)
class DeficitForecastAdmin(admin.ModelAdmin):
    list_display = ("variant", "average_daily_sales", "days_until_stockout", "recommended_restock_quantity", "risk_level", "last_calculated_at")
    list_filter = ("risk_level",)
