from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.selectors import resolve_store_profile

from .models import DeficitForecast, StockInInvoice, StockMovement
from .serializers import (
    DeficitForecastRecalculateSerializer,
    DeficitForecastSerializer,
    StockInInvoiceAcceptSerializer,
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

    @extend_schema(
        request=StockInInvoiceAcceptSerializer,
        responses={200: StockInInvoiceSerializer},
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="accept",
        serializer_class=StockInInvoiceAcceptSerializer,
    )
    def accept(self, request, pk=None):
        invoice = self.get_object()
        req_serializer = StockInInvoiceAcceptSerializer(data=request.data)
        req_serializer.is_valid(raise_exception=True)
        notes = req_serializer.validated_data.get("notes")
        if notes:
            invoice.notes = notes
            invoice.save(update_fields=["notes", "updated_at"])
        try:
            invoice.accept_invoice(user=request.user)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        invoice.refresh_from_db()
        return Response(
            StockInInvoiceSerializer(invoice, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK,
        )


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

    @extend_schema(
        request=DeficitForecastRecalculateSerializer,
        responses={200: DeficitForecastSerializer},
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="recalculate",
        serializer_class=DeficitForecastRecalculateSerializer,
    )
    def recalculate(self, request, pk=None):
        forecast = self.get_object()
        req_serializer = DeficitForecastRecalculateSerializer(data=request.data)
        req_serializer.is_valid(raise_exception=True)
        if "target_coverage_days" in req_serializer.validated_data:
            forecast.target_coverage_days = req_serializer.validated_data["target_coverage_days"]
        if "average_daily_sales" in req_serializer.validated_data:
            forecast.average_daily_sales = req_serializer.validated_data["average_daily_sales"]
        forecast.recalculate(save=True)
        return Response(
            DeficitForecastSerializer(forecast, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK,
        )
