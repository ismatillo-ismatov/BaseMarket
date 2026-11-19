from drf_spectacular.utils import extend_schema
from rest_framework import permissions, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.selectors import resolve_store_profile

from .models import BalanceTransaction, PayoutRequest, SellerBalance
from .serializers import (
    BalanceTransactionSerializer,
    PayoutRequestSerializer,
    SellerBalanceSerializer,
)


class SellerBalanceView(APIView):
    """Retrieve the authenticated seller's available and hold balance."""

    serializer_class = SellerBalanceSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        responses={200: SellerBalanceSerializer},
    )
    def get(self, request):
        profile = resolve_store_profile(request, create_for_authenticated=True)
        balance, _ = SellerBalance.objects.get_or_create(seller=profile)
        return Response(SellerBalanceSerializer(balance).data)


class BalanceTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BalanceTransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return BalanceTransaction.objects.none()
        return BalanceTransaction.objects.filter(
            balance__seller=profile
        ).select_related("balance__seller")


class PayoutRequestViewSet(viewsets.ModelViewSet):
    serializer_class = PayoutRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return PayoutRequest.objects.none()
        return PayoutRequest.objects.filter(
            seller=profile
        ).select_related("seller")

    @extend_schema(
        request=PayoutRequestSerializer,
        responses={201: PayoutRequestSerializer},
    )
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        profile = resolve_store_profile(
            self.request, create_for_authenticated=True
        )
        serializer.save(seller=profile)
