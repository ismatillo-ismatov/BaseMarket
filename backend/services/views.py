from decimal import Decimal
import hmac

from django.conf import settings
from django.db import transaction
from django.db.models import Max
from drf_spectacular.utils import OpenApiParameter, extend_schema
from drf_spectacular.types import OpenApiTypes
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.selectors import resolve_store_profile
from catalog.models import Product, ProductVariant
from finance.models import SellerBalance
from warehouse.models import StockMovement

from .lider_sync import (
    LiderCRMClient,
    LiderCRMConfigurationError,
    LiderCRMSyncError,
)
from .models import LiderWebhookOrder
from .serializers import (
    LiderSyncStatusResponseSerializer,
    LiderWebhookRequestSerializer,
    LiderWebhookResponseSerializer,
    PullLiderProductsRequestSerializer,
    PullLiderProductsResponseSerializer,
    PushLiderProductRequestSerializer,
    PushLiderProductResponseSerializer,
    PushLiderStockRequestSerializer,
    PushLiderStockResponseSerializer,
)


class LiderSyncStatusView(APIView):
    """Report Lider_crm integration configuration readiness and sync statistics."""

    serializer_class = LiderSyncStatusResponseSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        responses={200: LiderSyncStatusResponseSerializer},
    )
    def get(self, request):
        profile = resolve_store_profile(request, create_for_authenticated=True)
        products = Product.objects.filter(seller=profile)
        last_synced = products.aggregate(last=Max("last_synced_at"))["last"]

        return Response(
            {
                "api_url_configured": bool(settings.LIDER_CRM_API_URL),
                "api_key_configured": bool(settings.LIDER_CRM_API_KEY),
                "webhook_secret_configured": bool(
                    settings.LIDER_CRM_API_KEY or getattr(settings, "LIDER_CRM_WEBHOOK_SECRET", "")
                ),
                "lider_api_url": settings.LIDER_CRM_API_URL or None,
                "total_products": products.count(),
                "synced_products": products.filter(sync_status=Product.SyncStatus.SYNCED).count(),
                "pending_products": products.filter(sync_status=Product.SyncStatus.PENDING).count(),
                "failed_products": products.filter(sync_status=Product.SyncStatus.FAILED).count(),
                "last_synced_at": last_synced,
            }
        )


class PullLiderProductsView(APIView):
    """Trigger immediate product import from Lider_crm for the authenticated seller."""

    serializer_class = PullLiderProductsRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=PullLiderProductsRequestSerializer,
        responses={200: PullLiderProductsResponseSerializer},
    )
    def post(self, request):
        profile = resolve_store_profile(request, create_for_authenticated=True)
        client = LiderCRMClient()
        try:
            summary = client.pull_and_sync_products(profile)
        except LiderCRMConfigurationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except LiderCRMSyncError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response(
            {
                "created_products": summary.created_products,
                "updated_products": summary.updated_products,
                "synced_variants": summary.synced_variants,
                "total_fetched": summary.total_fetched,
            },
            status=status.HTTP_200_OK,
        )


class PushLiderProductView(APIView):
    """Push a single product and its SKU variants to Lider_crm."""

    serializer_class = PushLiderProductRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=PushLiderProductRequestSerializer,
        responses={200: PushLiderProductResponseSerializer},
    )
    def post(self, request, product_id: int):
        profile = resolve_store_profile(request, create_for_authenticated=True)
        try:
            product = (
                Product.objects.filter(seller=profile)
                .prefetch_related("variants")
                .select_related("seller")
                .get(pk=product_id)
            )
        except Product.DoesNotExist:
            return Response({"detail": "Mahsulot topilmadi."}, status=status.HTTP_404_NOT_FOUND)

        client = LiderCRMClient()
        try:
            result = client.push_product(product)
        except LiderCRMConfigurationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except LiderCRMSyncError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({"status": "synced", "remote": result}, status=status.HTTP_200_OK)


class PushLiderStockView(APIView):
    """Bulk push current SKU stock levels to Lider_crm."""

    serializer_class = PushLiderStockRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=PushLiderStockRequestSerializer,
        responses={200: PushLiderStockResponseSerializer},
    )
    def post(self, request):
        profile = resolve_store_profile(request, create_for_authenticated=True)
        variants = ProductVariant.objects.filter(product__seller=profile).select_related("product")
        sku_codes = request.data.get("sku_codes") if isinstance(request.data, dict) else None
        if sku_codes:
            variants = variants.filter(sku_code__in=sku_codes)
        client = LiderCRMClient()
        try:
            result = client.push_stock_levels(variants)
        except LiderCRMConfigurationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except LiderCRMSyncError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response(
            {"pushed_skus": variants.count(), "remote": result},
            status=status.HTTP_200_OK,
        )


def _compute_order_payout_amount(product: Product, quantity: int) -> Decimal:
    """Compute seller payout amount for the order quantity."""
    unit_amount = (
        product.net_seller_payout
        if product.net_seller_payout > Decimal("0.00")
        else product.base_seller_price
    )
    return (Decimal(str(unit_amount)) * Decimal(quantity)).quantize(Decimal("0.01"))


class LiderWebhookView(APIView):
    """
    Inbound Order Webhook from Lider CRM (`POST /api/sync/webhook/`).

    Authenticates via `X-Webhook-Secret == settings.LIDER_CRM_API_KEY`.
    Atomically updates SKU stock buckets (`in_stock`, `reserved`, `in_transit`),
    writes `StockMovement` audit records, and manages `SellerBalance` (`hold_balance` -> `available_balance`)
    with full idempotency protection.
    """

    serializer_class = LiderWebhookRequestSerializer
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="X-Webhook-Secret",
                type=OpenApiTypes.STR,
                location=OpenApiParameter.HEADER,
                required=True,
                description="Shared secret matching settings.LIDER_CRM_API_KEY",
            )
        ],
        request=LiderWebhookRequestSerializer,
        responses={200: LiderWebhookResponseSerializer},
    )
    def post(self, request):
        provided_secret = (request.headers.get("X-Webhook-Secret") or "").strip()
        expected_secret = (getattr(settings, "LIDER_CRM_API_KEY", "") or "").strip()
        if not expected_secret or not provided_secret or not hmac.compare_digest(
            provided_secret, expected_secret
        ):
            return Response(
                {"detail": "Invalid or missing X-Webhook-Secret header."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = LiderWebhookRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        order_id: str = validated["order_id"].strip()
        sku_code: str = validated["sku"].strip()
        quantity: int = int(validated["quantity"])
        incoming_status: str = validated["status"]

        with transaction.atomic():
            variant = (
                ProductVariant.objects.select_for_update(of=("self",))
                .select_related("product", "product__seller")
                .filter(sku_code=sku_code)
                .first()
            )
            if variant is None:
                return Response(
                    {"detail": f"SKU '{sku_code}' topilmadi."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            variant._skip_outbound_sync = True  # type: ignore[attr-defined]

            order_record = (
                LiderWebhookOrder.objects.select_for_update()
                .filter(order_id=order_id)
                .first()
            )

            balance, _ = SellerBalance.objects.select_for_update().get_or_create(
                seller=variant.product.seller
            )

            # Idempotency check:
            # 1) Same order_id + status repeated
            # 2) Order already in terminal state (DELIVERED, RETURNED, CANCELLED)
            # 3) Late CONFIRMED arriving after order is already IN_TRANSIT
            if order_record is not None:
                is_duplicate_status = order_record.status == incoming_status
                is_already_terminal = order_record.status in LiderWebhookOrder.TERMINAL_STATUSES
                is_stale_confirmed = (
                    order_record.status == LiderWebhookOrder.Status.IN_TRANSIT
                    and incoming_status == LiderWebhookOrder.Status.CONFIRMED
                )
                if is_duplicate_status or is_already_terminal or is_stale_confirmed:
                    return Response(
                        {
                            "detail": "Already processed",
                            "order_id": order_id,
                            "sku": variant.sku_code,
                            "quantity": order_record.quantity,
                            "status": order_record.status,
                            "in_stock": variant.in_stock,
                            "reserved": variant.reserved,
                            "in_transit": variant.in_transit,
                            "hold_balance": str(balance.hold_balance),
                            "available_balance": str(balance.available_balance),
                        },
                        status=status.HTTP_200_OK,
                    )

            # 1. CONFIRMED: in_stock -= quantity, reserved += quantity, StockMovement
            if incoming_status == LiderWebhookOrder.Status.CONFIRMED:
                if variant.in_stock < quantity:
                    return Response(
                        {"detail": f"SKU '{sku_code}' uchun omborda yetarli qoldiq yo'q."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                stock_before = variant.in_stock
                variant.in_stock = stock_before - quantity
                variant.reserved += quantity
                variant.save(update_fields=["in_stock", "reserved", "updated_at"])

                StockMovement.objects.create(
                    variant=variant,
                    movement_type=StockMovement.MovementType.ORDER_RESERVED,
                    quantity_change=-quantity,
                    stock_before=stock_before,
                    stock_after=variant.in_stock,
                    reference_id=order_id,
                    notes=f"Lider CRM order {order_id} CONFIRMED: reserved {quantity} units",
                )

                order_record = LiderWebhookOrder.objects.create(
                    order_id=order_id,
                    variant=variant,
                    sku_code=variant.sku_code,
                    quantity=quantity,
                    status=LiderWebhookOrder.Status.CONFIRMED,
                    hold_amount=Decimal("0.00"),
                    is_hold_active=False,
                )

            # 2. IN_TRANSIT: if previously CONFIRMED -> reserved -= quantity (else in_stock -= quantity),
            #    in_transit += quantity; hold_balance += payout amount & write BalanceTransaction
            elif incoming_status == LiderWebhookOrder.Status.IN_TRANSIT:
                qty = order_record.quantity if order_record is not None else quantity
                stock_before = variant.in_stock

                if order_record is not None and order_record.status == LiderWebhookOrder.Status.CONFIRMED:
                    if variant.reserved < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun band qilingan (reserved) qoldiq yetarli emas."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.reserved -= qty
                    variant.in_transit += qty
                    variant.save(update_fields=["reserved", "in_transit", "updated_at"])
                    qty_change = 0
                else:
                    if variant.in_stock < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun omborda yetarli qoldiq yo'q."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.in_stock = stock_before - qty
                    variant.in_transit += qty
                    variant.save(update_fields=["in_stock", "in_transit", "updated_at"])
                    qty_change = -qty

                StockMovement.objects.create(
                    variant=variant,
                    movement_type=StockMovement.MovementType.SHIPPED_IN_TRANSIT,
                    quantity_change=qty_change,
                    stock_before=stock_before,
                    stock_after=variant.in_stock,
                    reference_id=order_id,
                    notes=f"Lider CRM order {order_id} IN_TRANSIT ({qty} units)",
                )

                hold_amount = _compute_order_payout_amount(variant.product, qty)
                balance.hold_for_transit_order(
                    amount=hold_amount,
                    reference_order_id=order_id,
                    description=f"Lider CRM order {order_id} ({variant.sku_code} x {qty}) in-transit hold",
                )
                balance.refresh_from_db()

                if order_record is None:
                    order_record = LiderWebhookOrder.objects.create(
                        order_id=order_id,
                        variant=variant,
                        sku_code=variant.sku_code,
                        quantity=qty,
                        status=LiderWebhookOrder.Status.IN_TRANSIT,
                        hold_amount=hold_amount,
                        is_hold_active=True,
                    )
                else:
                    order_record.status = LiderWebhookOrder.Status.IN_TRANSIT
                    order_record.hold_amount = hold_amount
                    order_record.is_hold_active = True
                    order_record.save(update_fields=["status", "hold_amount", "is_hold_active", "updated_at"])

            # 3. DELIVERED: in_transit -= quantity; move hold_balance -> available_balance & BalanceTransaction
            elif incoming_status == LiderWebhookOrder.Status.DELIVERED:
                qty = order_record.quantity if order_record is not None else quantity
                stock_before = variant.in_stock

                # Handle case if DELIVERED arrived after CONFIRMED or directly without IN_TRANSIT
                if order_record is None:
                    if variant.in_stock < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun omborda yetarli qoldiq yo'q."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.in_stock = stock_before - qty
                    variant.in_transit += qty
                    variant.save(update_fields=["in_stock", "in_transit", "updated_at"])
                    hold_amount = _compute_order_payout_amount(variant.product, qty)
                    balance.hold_for_transit_order(
                        amount=hold_amount,
                        reference_order_id=order_id,
                        description=f"Lider CRM order {order_id} ({variant.sku_code} x {qty}) in-transit hold",
                    )
                    balance.refresh_from_db()
                    order_record = LiderWebhookOrder.objects.create(
                        order_id=order_id,
                        variant=variant,
                        sku_code=variant.sku_code,
                        quantity=qty,
                        status=LiderWebhookOrder.Status.IN_TRANSIT,
                        hold_amount=hold_amount,
                        is_hold_active=True,
                    )
                elif order_record.status == LiderWebhookOrder.Status.CONFIRMED:
                    if variant.reserved < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun reserved qoldiq yetarli emas."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.reserved -= qty
                    variant.in_transit += qty
                    variant.save(update_fields=["reserved", "in_transit", "updated_at"])
                    hold_amount = _compute_order_payout_amount(variant.product, qty)
                    balance.hold_for_transit_order(
                        amount=hold_amount,
                        reference_order_id=order_id,
                        description=f"Lider CRM order {order_id} ({variant.sku_code} x {qty}) in-transit hold",
                    )
                    balance.refresh_from_db()
                    order_record.status = LiderWebhookOrder.Status.IN_TRANSIT
                    order_record.hold_amount = hold_amount
                    order_record.is_hold_active = True
                    order_record.save(update_fields=["status", "hold_amount", "is_hold_active", "updated_at"])

                if variant.in_transit < qty:
                    return Response(
                        {"detail": f"SKU '{sku_code}' uchun yo'ldagi (in_transit) qoldiq yetarli emas."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                variant.in_transit -= qty
                variant.save(update_fields=["in_transit", "updated_at"])

                StockMovement.objects.create(
                    variant=variant,
                    movement_type=StockMovement.MovementType.DELIVERED,
                    quantity_change=0,
                    stock_before=variant.in_stock,
                    stock_after=variant.in_stock,
                    reference_id=order_id,
                    notes=f"Lider CRM order {order_id} DELIVERED ({qty} units)",
                )

                release_amount = (
                    order_record.hold_amount
                    if order_record.hold_amount > Decimal("0.00")
                    else _compute_order_payout_amount(variant.product, qty)
                )
                balance.release_transit_hold(
                    amount=release_amount,
                    reference_order_id=order_id,
                    description=f"Lider CRM order {order_id} ({variant.sku_code} x {qty}) delivered payout released",
                )
                balance.refresh_from_db()

                order_record.status = LiderWebhookOrder.Status.DELIVERED
                order_record.is_hold_active = False
                order_record.save(update_fields=["status", "is_hold_active", "updated_at"])

            # 4. RETURNED or CANCELLED: return quantity from reserved or in_transit back to in_stock;
            #    if hold_balance was held, revert it.
            elif incoming_status in (
                LiderWebhookOrder.Status.RETURNED,
                LiderWebhookOrder.Status.CANCELLED,
            ):
                if order_record is None:
                    return Response(
                        {"detail": f"Buyurtma '{order_id}' topilmadi."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                qty = order_record.quantity
                stock_before = variant.in_stock

                if order_record.status == LiderWebhookOrder.Status.CONFIRMED:
                    if variant.reserved < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun reserved qoldiq yetarli emas."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.reserved -= qty
                    variant.in_stock = stock_before + qty
                    variant.save(update_fields=["in_stock", "reserved", "updated_at"])
                elif order_record.status == LiderWebhookOrder.Status.IN_TRANSIT:
                    if variant.in_transit < qty:
                        return Response(
                            {"detail": f"SKU '{sku_code}' uchun in_transit qoldiq yetarli emas."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    variant.in_transit -= qty
                    variant.in_stock = stock_before + qty
                    variant.save(update_fields=["in_stock", "in_transit", "updated_at"])

                    if order_record.is_hold_active and order_record.hold_amount > Decimal("0.00"):
                        balance.revert_transit_hold(
                            amount=order_record.hold_amount,
                            reference_order_id=order_id,
                            description=f"Lider CRM order {order_id} {incoming_status}: transit hold reverted",
                        )
                        balance.refresh_from_db()

                StockMovement.objects.create(
                    variant=variant,
                    movement_type=StockMovement.MovementType.RETURNED,
                    quantity_change=qty,
                    stock_before=stock_before,
                    stock_after=variant.in_stock,
                    reference_id=order_id,
                    notes=f"Lider CRM order {order_id} {incoming_status}: {qty} units returned to in_stock",
                )

                order_record.status = incoming_status
                order_record.is_hold_active = False
                order_record.save(update_fields=["status", "is_hold_active", "updated_at"])

            if hasattr(variant, "deficit_forecast"):
                variant.deficit_forecast.recalculate(save=True)

            return Response(
                {
                    "detail": "Processed",
                    "order_id": order_id,
                    "sku": variant.sku_code,
                    "quantity": order_record.quantity,
                    "status": order_record.status,
                    "in_stock": variant.in_stock,
                    "reserved": variant.reserved,
                    "in_transit": variant.in_transit,
                    "hold_balance": str(balance.hold_balance),
                    "available_balance": str(balance.available_balance),
                },
                status=status.HTTP_200_OK,
            )
