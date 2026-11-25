from decimal import Decimal

from django.db import models


class LiderWebhookOrder(models.Model):
    """
    Idempotent state tracker for orders received from Lider CRM via POST /api/sync/webhook/.
    Tracks current order status, reserved/in_transit quantities, and seller hold_balance amounts.
    """

    class Status(models.TextChoices):
        CONFIRMED = "CONFIRMED", "Confirmed"
        IN_TRANSIT = "IN_TRANSIT", "In Transit"
        DELIVERED = "DELIVERED", "Delivered"
        RETURNED = "RETURNED", "Returned"
        CANCELLED = "CANCELLED", "Cancelled"

    TERMINAL_STATUSES = {
        Status.DELIVERED,
        Status.RETURNED,
        Status.CANCELLED,
    }

    order_id = models.CharField(max_length=128, unique=True, db_index=True)
    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.CASCADE,
        related_name="lider_orders",
    )
    sku_code = models.CharField(max_length=64)
    quantity = models.PositiveIntegerField()
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
    )
    hold_amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    is_hold_active = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.order_id} ({self.sku_code} x {self.quantity}) [{self.status}]"
