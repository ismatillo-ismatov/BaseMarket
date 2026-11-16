from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import StoreProfile

from .models import DeficitForecast, StockInInvoice, StockMovement
from .serializers import (
    DeficitForecastSerializer,
    StockInInvoiceSerializer,
    StockMovementSerializer,
)


def _get_or_create_store_profile(user) -> StoreProfile:
    profile, _ = StoreProfile.objects.get_or_create(
        user=user,
        defaults={"store_name": f"{user.username} Store"},
    )
    return profile


class StockInInvoiceViewSet(viewsets.ModelViewSet):
    """Manage Kirim nakladnoy (stock-in invoices) and accept deliveries into stock."""

    serializer_class = StockInInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return (
            StockInInvoice.objects.filter(seller__user=self.request.user)
            .prefetch_related("items__variant__product")
            .select_related("seller")
        )

    def perform_create(self, serializer):
        store_profile = _get_or_create_store_profile(self.request.user)
        serializer.save(seller=store_profile)

    @action(detail=True, methods=["post"], url_path="accept")
    def accept(self, request, pk=None):
        invoice = self.get_object()
        try:
            invoice.accept_invoice(user=request.user)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        invoice.refresh_from_db()
        return Response(self.get_serializer(invoice).data, status=status.HTTP_200_OK)


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only warehouse stock movement ledger."""

    serializer_class = StockMovementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return StockMovement.objects.filter(
            variant__product__seller__user=self.request.user
        ).select_related("variant__product", "invoice")


class DeficitForecastViewSet(viewsets.ModelViewSet):
    """Out-of-stock deficit forecast and restock recommendations per SKU."""

    serializer_class = DeficitForecastSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return DeficitForecast.objects.filter(
            variant__product__seller__user=self.request.user
        ).select_related("variant__product")

    @action(detail=True, methods=["post"], url_path="recalculate")
    def recalculate(self, request, pk=None):
        forecast = self.get_object()
        forecast.recalculate(save=True)
        return Response(self.get_serializer(forecast).data, status=status.HTTP_200_OK)
