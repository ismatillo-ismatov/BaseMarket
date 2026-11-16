from django.db import transaction
from rest_framework import serializers

from .models import BalanceTransaction, PayoutRequest, SellerBalance


class SellerBalanceSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="seller.store_name", read_only=True)

    class Meta:
        model = SellerBalance
        fields = [
            "id",
            "seller",
            "store_name",
            "available_balance",
            "hold_balance",
            "total_earned",
            "total_withdrawn",
            "updated_at",
        ]
        read_only_fields = fields


class BalanceTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BalanceTransaction
        fields = [
            "id",
            "transaction_type",
            "bucket",
            "amount",
            "reference_order_id",
            "description",
            "created_at",
        ]
        read_only_fields = fields


class PayoutRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayoutRequest
        fields = [
            "id",
            "seller",
            "amount",
            "destination_card_or_iban",
            "recipient_name",
            "status",
            "rejection_reason",
            "processed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "seller",
            "status",
            "rejection_reason",
            "processed_at",
            "created_at",
            "updated_at",
        ]

    @transaction.atomic
    def create(self, validated_data):
        seller = validated_data["seller"]
        amount = validated_data["amount"]

        balance, _ = SellerBalance.objects.select_for_update().get_or_create(seller=seller)
        if balance.available_balance < amount:
            raise serializers.ValidationError(
                {"amount": "Requested payout exceeds available_balance."}
            )

        balance.available_balance -= amount
        balance.save(update_fields=["available_balance", "updated_at"])

        payout = PayoutRequest.objects.create(**validated_data)
        BalanceTransaction.objects.create(
            balance=balance,
            transaction_type=BalanceTransaction.TransactionType.PAYOUT_HOLD,
            bucket=BalanceTransaction.Bucket.AVAILABLE,
            amount=-amount,
            reference_order_id=f"PAYOUT-{payout.pk}",
            description=f"Payout request #{payout.pk} submitted",
        )
        return payout
