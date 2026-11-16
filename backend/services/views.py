import json

from django.conf import settings
from django.db.models import Max
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import StoreProfile
from catalog.models import Product, ProductVariant

from .lider_sync import (
    LiderCRMClient,
    LiderCRMConfigurationError,
    LiderCRMSyncError,
)


def _get_or_create_store_profile(user) -> StoreProfile:
    profile, _ = StoreProfile.objects.get_or_create(
        user=user,
        defaults={"store_name": f"{user.username} Store"},
    )
    return profile


class LiderSyncStatusView(APIView):
    """Report Lider_crm integration configuration readiness and sync statistics."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile = _get_or_create_store_profile(request.user)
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

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        profile = _get_or_create_store_profile(request.user)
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

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        try:
            product = (
                Product.objects.filter(seller__user=request.user)
                .prefetch_related("variants")
                .select_related("seller")
                .get(pk=product_id)
            )
        except Product.DoesNotExist:
            return Response({"detail": "Product not found."}, status=status.HTTP_404_NOT_FOUND)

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

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        profile = _get_or_create_store_profile(request.user)
        variants = ProductVariant.objects.filter(product__seller=profile).select_related("product")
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

    permission_classes = [permissions.AllowAny]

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
