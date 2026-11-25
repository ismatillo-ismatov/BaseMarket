from decimal import Decimal
import math
import uuid

from django.conf import settings
from django.db import models, transaction
from django.utils import timezone


class StockInInvoice(models.Model):
    """Kirim nakladnoy (Stock-in invoice) for receiving seller inventory into BaseMarket hubs."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SUBMITTED = "SUBMITTED", "Submitted to Warehouse"
        ACCEPTED = "ACCEPTED", "Accepted & Stocked"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"

    invoice_number = models.CharField(max_length=40, unique=True, blank=True)
    seller = models.ForeignKey(
        "accounts.StoreProfile",
        on_delete=models.CASCADE,
        related_name="stock_in_invoices",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    warehouse_location = models.CharField(
        max_length=128,
        default="Tashkent Main Fulfillment Hub",
    )
    notes = models.TextField(blank=True)
    expected_delivery_date = models.DateField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    accepted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="accepted_stock_invoices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def _generate_invoice_number(self) -> str:
        date_part = timezone.now().strftime("%Y%m%d")
        suffix = uuid.uuid4().hex[:4].upper()
        return f"KN-{date_part}-{suffix}"

    def save(self, *args, **kwargs) -> None:
        if not self.invoice_number:
            candidate = self._generate_invoice_number()
            while StockInInvoice.objects.filter(invoice_number=candidate).exclude(pk=self.pk).exists():
                candidate = self._generate_invoice_number()
            self.invoice_number = candidate
        super().save(*args, **kwargs)

    @transaction.atomic
    def accept_invoice(
        self,
        user=None,
        items_accepted: dict[int, int] | None = None,
        variant_accepted: dict[int, int] | None = None,
        default_accepted_quantity: int | None = None,
    ) -> None:
        """Accept this Kirim nakladnoy, increment variant stock, and record stock movements."""
        invoice = StockInInvoice.objects.select_for_update().get(pk=self.pk)
        if invoice.status == self.Status.ACCEPTED:
            raise ValueError("Invoice is already accepted.")
        if invoice.status in (self.Status.CANCELLED, self.Status.REJECTED):
            raise ValueError("Cannot accept a rejected or cancelled invoice.")

        items_map = items_accepted or {}
        variants_map = variant_accepted or {}

        items = invoice.items.select_related("variant").select_for_update()
        for item in items:
            if item.id in items_map:
                qty = int(items_map[item.id])
            elif item.variant_id in variants_map:
                qty = int(variants_map[item.variant_id])
            elif default_accepted_quantity is not None:
                qty = int(default_accepted_quantity)
            else:
                qty = (
                    item.accepted_quantity
                    if item.accepted_quantity > 0
                    else item.declared_quantity
                )

            if qty < 0:
                raise ValueError("Accepted quantity cannot be negative.")

            item.accepted_quantity = qty
            item.save(update_fields=["accepted_quantity"])

            if qty <= 0:
                continue

            variant = item.variant
            stock_before = variant.in_stock
            variant.in_stock = stock_before + qty
            variant.save(update_fields=["in_stock", "updated_at"])

            StockMovement.objects.create(
                variant=variant,
                movement_type=StockMovement.MovementType.INVOICE_IN,
                quantity_change=qty,
                stock_before=stock_before,
                stock_after=variant.in_stock,
                invoice=invoice,
                reference_id=invoice.invoice_number,
                notes=f"Stock-in accepted from Kirim nakladnoy {invoice.invoice_number}",
                performed_by=user,
            )

            if hasattr(variant, "deficit_forecast"):
                variant.deficit_forecast.recalculate(save=True)

        invoice.status = self.Status.ACCEPTED
        invoice.accepted_at = timezone.now()
        invoice.accepted_by = user
        invoice.save(update_fields=["status", "accepted_at", "accepted_by", "updated_at"])

    @transaction.atomic
    def reject_invoice(self, user=None, notes: str | None = None) -> None:
        """Reject this Kirim nakladnoy without incrementing stock."""
        invoice = StockInInvoice.objects.select_for_update().get(pk=self.pk)
        if invoice.status == self.Status.ACCEPTED:
            raise ValueError("Cannot reject an already accepted invoice.")
        if invoice.status in (self.Status.CANCELLED, self.Status.REJECTED):
            raise ValueError("Invoice is already rejected or cancelled.")

        invoice.items.update(accepted_quantity=0)
        invoice.status = self.Status.REJECTED
        if notes:
            invoice.notes = notes
        invoice.save(update_fields=["status", "notes", "updated_at"])

    def __str__(self) -> str:
        return f"{self.invoice_number} ({self.status})"


class StockInInvoiceItem(models.Model):
    """Line item belonging to a Kirim nakladnoy."""

    invoice = models.ForeignKey(
        StockInInvoice,
        on_delete=models.CASCADE,
        related_name="items",
    )
    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.PROTECT,
        related_name="invoice_items",
    )
    declared_quantity = models.PositiveIntegerField()
    accepted_quantity = models.PositiveIntegerField(default=0)
    declared_unit_cost = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )

    class Meta:
        unique_together = ("invoice", "variant")

    def __str__(self) -> str:
        return f"{self.invoice.invoice_number} - {self.variant.sku_code} x {self.declared_quantity}"


class StockMovement(models.Model):
    """Immutable audit log of all warehouse stock level changes."""

    class MovementType(models.TextChoices):
        INVOICE_IN = "INVOICE_IN", "Kirim Nakladnoy Stock-In"
        ORDER_RESERVED = "ORDER_RESERVED", "Order Reserved"
        SHIPPED_IN_TRANSIT = "SHIPPED_IN_TRANSIT", "Shipped In Transit"
        DELIVERED = "DELIVERED", "Order Delivered"
        RETURNED = "RETURNED", "Customer Return"
        MANUAL_ADJUSTMENT = "MANUAL_ADJUSTMENT", "Manual Adjustment"

    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.CASCADE,
        related_name="stock_movements",
    )
    movement_type = models.CharField(
        max_length=24,
        choices=MovementType.choices,
    )
    quantity_change = models.IntegerField()
    stock_before = models.PositiveIntegerField()
    stock_after = models.PositiveIntegerField()
    invoice = models.ForeignKey(
        StockInInvoice,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="movements",
    )
    reference_id = models.CharField(max_length=128, blank=True)
    notes = models.TextField(blank=True)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_movements",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        sign = "+" if self.quantity_change >= 0 else ""
        return f"{self.variant.sku_code} {sign}{self.quantity_change} ({self.movement_type})"


class DeficitForecast(models.Model):
    """Out-of-stock risk & restock recommendation tracker per SKU."""

    class RiskLevel(models.TextChoices):
        HEALTHY = "HEALTHY", "Healthy"
        WARNING = "WARNING", "Warning (< 14 days)"
        CRITICAL = "CRITICAL", "Critical (< 7 days)"
        OUT_OF_STOCK = "OUT_OF_STOCK", "Out of Stock"

    variant = models.OneToOneField(
        "catalog.ProductVariant",
        on_delete=models.CASCADE,
        related_name="deficit_forecast",
    )
    average_daily_sales = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    days_until_stockout = models.PositiveIntegerField(default=999)
    recommended_restock_quantity = models.PositiveIntegerField(default=0)
    target_coverage_days = models.PositiveIntegerField(default=21)
    risk_level = models.CharField(
        max_length=16,
        choices=RiskLevel.choices,
        default=RiskLevel.HEALTHY,
    )
    last_calculated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["days_until_stockout"]

    def recalculate(self, save: bool = True) -> "DeficitForecast":
        sellable = self.variant.sellable_stock
        daily_rate = float(self.average_daily_sales)

        if sellable <= 0:
            self.days_until_stockout = 0
            self.risk_level = self.RiskLevel.OUT_OF_STOCK
            target_units = math.ceil(daily_rate * self.target_coverage_days) if daily_rate > 0 else 10
            self.recommended_restock_quantity = max(target_units, 1)
        elif daily_rate <= 0:
            self.days_until_stockout = 999
            self.risk_level = self.RiskLevel.HEALTHY
            self.recommended_restock_quantity = 0
        else:
            days = math.floor(sellable / daily_rate)
            self.days_until_stockout = min(days, 999)
            target_total = math.ceil(daily_rate * self.target_coverage_days)
            self.recommended_restock_quantity = max(0, target_total - sellable)

            if days < 7:
                self.risk_level = self.RiskLevel.CRITICAL
            elif days < 14:
                self.risk_level = self.RiskLevel.WARNING
            else:
                self.risk_level = self.RiskLevel.HEALTHY

        if save:
            self.save()
        return self

    def __str__(self) -> str:
        return f"{self.variant.sku_code} - {self.risk_level} ({self.days_until_stockout}d)"


# Aliases for domain terminology compatibility (InboundInvoice / InboundInvoiceItem)
InboundInvoice = StockInInvoice
InboundInvoiceItem = StockInInvoiceItem
