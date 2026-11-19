from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.selectors import resolve_store_profile

from .models import Category, Product, ProductVariant
from .pricing import calculate_product_pricing
from .serializers import (
    CategorySerializer,
    PriceCalculationRequestSerializer,
    PriceCalculationResponseSerializer,
    ProductSerializer,
    ProductVariantSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.filter(is_active=True)
    serializer_class = CategorySerializer
    permission_classes = [permissions.IsAuthenticated]


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return Product.objects.none()
        return (
            Product.objects.filter(seller=profile)
            .select_related("category", "seller")
            .prefetch_related("variants")
        )

    def perform_create(self, serializer):
        store_profile = resolve_store_profile(
            self.request, create_for_authenticated=True
        )
        serializer.save(seller=store_profile)


class ProductVariantViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVariantSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        profile = resolve_store_profile(self.request)
        if profile is None:
            return ProductVariant.objects.none()
        return ProductVariant.objects.filter(
            product__seller=profile
        ).select_related("product")


class PricingCalculatorView(APIView):
    """Stateless endpoint to preview BaseMarket commission, payout, and CPA offer price."""

    serializer_class = PriceCalculationRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=PriceCalculationRequestSerializer,
        responses=PriceCalculationResponseSerializer,
    )
    def post(self, request):
        serializer = PriceCalculationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        breakdown = calculate_product_pricing(
            base_seller_price=data["base_seller_price"],
            offer_price=data.get("offer_price", 0),
            platform_commission_rate=data.get("platform_commission_rate"),
        )
        return Response(
            {
                "base_seller_price": breakdown.base_seller_price,
                "platform_commission_rate": breakdown.platform_commission_rate,
                "platform_commission_amount": breakdown.platform_commission_amount,
                "net_seller_payout": breakdown.net_seller_payout,
                "offer_price": breakdown.offer_price,
                "final_customer_price": breakdown.final_customer_price,
            },
            status=status.HTTP_200_OK,
        )
