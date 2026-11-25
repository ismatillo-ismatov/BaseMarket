from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.selectors import is_warehouse_user, resolve_store_profile

from .models import DeficitForecast, StockInInvoice, StockMovement
from .serializers import (
    DeficitForecastRecalculateSerializer,
    DeficitForecastSerializer,
    StockInInvoiceAcceptSerializer,
    StockInInvoiceRejectSerializer,
    StockInInvoiceSerializer,
    StockMovementSerializer,
)


class IsWarehouseManager(permissions.BasePermission):
    """Allow access only to Warehouse Managers / Staff users."""

    message = "Faqat omborchi (Warehouse Manager / Staff) nakladnoyni tasdiqlashi yoki rad etishi mumkin."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and is_warehouse_user(request.user)
        )


class StockInInvoiceViewSet(viewsets.ModelViewSet):
    """Manage Kirim nakladnoy (stock-in invoices) and accept/reject deliveries into stock."""

    serializer_class = StockInInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        base_qs = StockInInvoice.objects.prefetch_related(
            "items__variant__product"
        ).select_related("seller", "seller__user", "accepted_by")

        if is_warehouse_user(self.request.user):
            status_param = self.request.query_params.get("status")
            if status_param:
                return base_qs.filter(status=status_param.upper())
            return base_qs

        profile = resolve_store_profile(self.request)
        if profile is None:
            return StockInInvoice.objects.none()
        return base_qs.filter(seller=profile)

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
        permission_classes=[permissions.IsAuthenticated, IsWarehouseManager],
        serializer_class=StockInInvoiceAcceptSerializer,
    )
    def accept(self, request, pk=None):
        invoice = self.get_object()
        req_serializer = StockInInvoiceAcceptSerializer(data=request.data)
        req_serializer.is_valid(raise_exception=True)
        validated = req_serializer.validated_data

        notes = validated.get("notes")
        if notes:
            invoice.notes = notes
            invoice.save(update_fields=["notes", "updated_at"])

        items_accepted: dict[int, int] = {}
        variant_accepted: dict[int, int] = {}

        for raw_id, qty in (validated.get("accepted_quantities") or {}).items():
            try:
                items_accepted[int(raw_id)] = int(qty)
            except (TypeError, ValueError):
                continue

        for entry in validated.get("items") or []:
            qty = int(entry["accepted_quantity"])
            item_id = entry.get("id") or entry.get("item_id")
            variant_id = entry.get("variant")
            if item_id is not None:
                items_accepted[int(item_id)] = qty
            elif variant_id is not None:
                variant_accepted[int(variant_id)] = qty

        default_accepted_quantity = validated.get("accepted_quantity")

        try:
            invoice.accept_invoice(
                user=request.user,
                items_accepted=items_accepted,
                variant_accepted=variant_accepted,
                default_accepted_quantity=default_accepted_quantity,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        invoice.refresh_from_db()
        return Response(
            StockInInvoiceSerializer(
                invoice, context=self.get_serializer_context()
            ).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        request=StockInInvoiceRejectSerializer,
        responses={200: StockInInvoiceSerializer},
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="reject",
        permission_classes=[permissions.IsAuthenticated, IsWarehouseManager],
        serializer_class=StockInInvoiceRejectSerializer,
    )
    def reject(self, request, pk=None):
        invoice = self.get_object()
        req_serializer = StockInInvoiceRejectSerializer(data=request.data)
        req_serializer.is_valid(raise_exception=True)
        validated = req_serializer.validated_data
        notes = (validated.get("notes") or validated.get("reason") or "").strip()

        try:
            invoice.reject_invoice(user=request.user, notes=notes or None)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        invoice.refresh_from_db()
        return Response(
            StockInInvoiceSerializer(
                invoice, context=self.get_serializer_context()
            ).data,
            status=status.HTTP_200_OK,
        )


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only warehouse stock movement ledger."""

    serializer_class = StockMovementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        base_qs = StockMovement.objects.select_related(
            "variant__product__seller", "invoice", "performed_by"
        )
        if is_warehouse_user(self.request.user):
            qs = base_qs
        else:
            profile = resolve_store_profile(self.request)
            if profile is None:
                return StockMovement.objects.none()
            qs = base_qs.filter(variant__product__seller=profile)

        product_id = (
            self.request.query_params.get("product")
            or self.request.query_params.get("product_id")
        )
        if product_id and str(product_id).isdigit():
            qs = qs.filter(variant__product_id=int(product_id))

        variant_id = self.request.query_params.get("variant")
        if variant_id and str(variant_id).isdigit():
            qs = qs.filter(variant_id=int(variant_id))

        return qs


class DeficitForecastViewSet(viewsets.ModelViewSet):
    """Out-of-stock deficit forecast and restock recommendations per SKU."""

    serializer_class = DeficitForecastSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        base_qs = DeficitForecast.objects.select_related(
            "variant__product__seller"
        )
        if is_warehouse_user(self.request.user):
            return base_qs
        profile = resolve_store_profile(self.request)
        if profile is None:
            return DeficitForecast.objects.none()
        return base_qs.filter(variant__product__seller=profile)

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
