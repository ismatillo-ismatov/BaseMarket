from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.selectors import resolve_store_profile

from .models import DeficitForecast, StockInInvoice, StockMovement
from .serializers import (
    DeficitForecastSerializer,
    StockInInvoiceSerializer,
    StockMovementSerializer,
)


class StockInInvoiceViewSet(viewsets.ModelViewSet):
    """Manage Kirim nakladnoy (stock-in invoices) and accept deliveries into stock."""

    serializer_class = StockInInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return StockInInvoice.objects.none()
        return (
            StockInInvoice.objects.filter(seller=profile)
            .prefetch_related("items__variant__product")
            .select_related("seller")
        )

    def perform_create(self, serializer):
        store_profile = resolve_store_profile(
            self.request, create_for_authenticated=True
        )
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
        profile = resolve_store_profile(self.request)
        if profile is None:
            return StockMovement.objects.none()
        return StockMovement.objects.filter(
            variant__product__seller=profile
        ).select_related("variant__product", "invoice")


class DeficitForecastViewSet(viewsets.ModelViewSet):
    """Out-of-stock deficit forecast and restock recommendations per SKU."""

    serializer_class = DeficitForecastSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return DeficitForecast.objects.none()
        return DeficitForecast.objects.filter(
            variant__product__seller=profile
        ).select_related("variant__product")

    @action(detail=True, methods=["post"], url_path="recalculate")
    def recalculate(self, request, pk=None):
        forecast = self.get_object()
        forecast.recalculate(save=True)
        return Response(self.get_serializer(forecast).data, status=status.HTTP_200_OK)
