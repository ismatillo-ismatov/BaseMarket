import json

from django.conf import settings
from django.db.models import Max
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.selectors import resolve_store_profile
from catalog.models import Product, ProductVariant

from .lider_sync import (
    LiderCRMClient,
    LiderCRMConfigurationError,
    LiderCRMSyncError,
)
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
                "webhook_secret_configured": bool(settings.LIDER_CRM_WEBHOOK_SECRET),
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


class LiderWebhookView(APIView):
    """Receive signed webhook events from Lider_crm (order status, stock adjustments)."""

    serializer_class = LiderWebhookRequestSerializer
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        request=LiderWebhookRequestSerializer,
        responses={200: LiderWebhookResponseSerializer},
    )
    def post(self, request):
        signature = request.headers.get("X-Lider-Signature", "")
        client = LiderCRMClient()
        if not client.verify_webhook_signature(request.body, signature):
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_403_FORBIDDEN)

        try:
            payload = json.loads(request.body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return Response({"detail": "Malformed JSON payload."}, status=status.HTTP_400_BAD_REQUEST)

        event_type = payload.get("event", "unknown")
        return Response({"received": True, "event": event_type}, status=status.HTTP_200_OK)
