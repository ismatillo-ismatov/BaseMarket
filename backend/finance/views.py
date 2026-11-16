from rest_framework import permissions, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import StoreProfile

from .models import BalanceTransaction, PayoutRequest, SellerBalance
from .serializers import (
    BalanceTransactionSerializer,
    PayoutRequestSerializer,
    SellerBalanceSerializer,
)


def _get_or_create_store_profile(user) -> StoreProfile:
    profile, _ = StoreProfile.objects.get_or_create(
        user=user,
        defaults={"store_name": f"{user.username} Store"},
    )
    return profile


class SellerBalanceView(APIView):
    """Retrieve the authenticated seller's available and hold balance."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile = _get_or_create_store_profile(request.user)
        balance, _ = SellerBalance.objects.get_or_create(seller=profile)
        return Response(SellerBalanceSerializer(balance).data)


class BalanceTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BalanceTransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return BalanceTransaction.objects.filter(
            balance__seller__user=self.request.user
        ).select_related("balance__seller")


class PayoutRequestViewSet(viewsets.ModelViewSet):
    serializer_class = PayoutRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return PayoutRequest.objects.filter(
            seller__user=self.request.user
        ).select_related("seller")

    def perform_create(self, serializer):
        profile = _get_or_create_store_profile(self.request.user)
        serializer.save(seller=profile)
