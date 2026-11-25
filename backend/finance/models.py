from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models, transaction


class SellerBalance(models.Model):
    """Seller financial ledger with Available vs Hold (in-transit) balance buckets."""

    seller = models.OneToOneField(
        "accounts.StoreProfile",
        on_delete=models.CASCADE,
        related_name="balance",
    )
    available_balance = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    hold_balance = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Funds temporarily held for orders currently in transit.",
    )
    total_earned = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_withdrawn = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    updated_at = models.DateTimeField(auto_now=True)

    @transaction.atomic
    def hold_for_transit_order(self, amount: Decimal, reference_order_id: str, description: str = "") -> None:
        bal = SellerBalance.objects.select_for_update().get(pk=self.pk)
        bal.hold_balance += amount
        bal.save(update_fields=["hold_balance", "updated_at"])
        BalanceTransaction.objects.create(
            balance=bal,
            transaction_type=BalanceTransaction.TransactionType.ORDER_TRANSIT_HOLD,
            bucket=BalanceTransaction.Bucket.HOLD,
            amount=amount,
            reference_order_id=reference_order_id,
            description=description or f"In-transit hold for order {reference_order_id}",
        )

    @transaction.atomic
    def release_transit_hold(self, amount: Decimal, reference_order_id: str, description: str = "") -> None:
        bal = SellerBalance.objects.select_for_update().get(pk=self.pk)
        if bal.hold_balance < amount:
            raise ValueError("Insufficient hold_balance to release.")
        bal.hold_balance -= amount
        bal.available_balance += amount
        bal.total_earned += amount
        bal.save(update_fields=["hold_balance", "available_balance", "total_earned", "updated_at"])
        BalanceTransaction.objects.create(
            balance=bal,
            transaction_type=BalanceTransaction.TransactionType.ORDER_DELIVERED_RELEASE,
            bucket=BalanceTransaction.Bucket.AVAILABLE,
            amount=amount,
            reference_order_id=reference_order_id,
            description=description or f"Delivered order payout released ({reference_order_id})",
        )

    @transaction.atomic
    def revert_transit_hold(self, amount: Decimal, reference_order_id: str, description: str = "") -> None:
        bal = SellerBalance.objects.select_for_update().get(pk=self.pk)
        revert_amount = min(bal.hold_balance, amount)
        if revert_amount <= Decimal("0.00"):
            return
        bal.hold_balance -= revert_amount
        bal.save(update_fields=["hold_balance", "updated_at"])
        BalanceTransaction.objects.create(
            balance=bal,
            transaction_type=BalanceTransaction.TransactionType.ORDER_CANCELLED_REVERT,
            bucket=BalanceTransaction.Bucket.HOLD,
            amount=-revert_amount,
            reference_order_id=reference_order_id,
            description=description or f"In-transit hold reverted for order {reference_order_id}",
        )

    def __str__(self) -> str:
        return f"{self.seller.store_name} (Available: {self.available_balance} UZS, Hold: {self.hold_balance} UZS)"


class BalanceTransaction(models.Model):
    """Immutable financial ledger entry for seller balance changes."""

    class TransactionType(models.TextChoices):
        ORDER_TRANSIT_HOLD = "ORDER_TRANSIT_HOLD", "Order In-Transit Hold"
        ORDER_DELIVERED_RELEASE = "ORDER_DELIVERED_RELEASE", "Order Delivered Release"
        ORDER_CANCELLED_REVERT = "ORDER_CANCELLED_REVERT", "Order Cancelled Revert"
        PLATFORM_COMMISSION = "PLATFORM_COMMISSION", "Platform Commission Deduction"
        OFFER_CPA_FEE = "OFFER_CPA_FEE", "CPA / Targetolog Offer Fee"
        PAYOUT_HOLD = "PAYOUT_HOLD", "Payout Request Hold"
        PAYOUT_COMPLETED = "PAYOUT_COMPLETED", "Payout Completed"
        PAYOUT_REJECTED = "PAYOUT_REJECTED", "Payout Rejected Refund"

    class Bucket(models.TextChoices):
        AVAILABLE = "AVAILABLE", "Available Balance"
        HOLD = "HOLD", "Hold Balance (In Transit)"

    balance = models.ForeignKey(
        SellerBalance,
        on_delete=models.CASCADE,
        related_name="transactions",
    )
    transaction_type = models.CharField(
        max_length=32,
        choices=TransactionType.choices,
    )
    bucket = models.CharField(
        max_length=16,
        choices=Bucket.choices,
    )
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    reference_order_id = models.CharField(max_length=128, blank=True)
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.transaction_type}: {self.amount} UZS ({self.bucket})"


class PayoutRequest(models.Model):
    """Seller withdrawal request against available_balance."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Review"
        PROCESSING = "PROCESSING", "Processing Bank Transfer"
        PAID = "PAID", "Paid"
        REJECTED = "REJECTED", "Rejected"

    seller = models.ForeignKey(
        "accounts.StoreProfile",
        on_delete=models.CASCADE,
        related_name="payout_requests",
    )
    amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1000.00"))],
    )
    destination_card_or_iban = models.CharField(max_length=64)
    recipient_name = models.CharField(max_length=128)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    rejection_reason = models.TextField(blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Payout #{self.pk} - {self.seller.store_name}: {self.amount} UZS ({self.status})"
