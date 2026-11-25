from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.selectors import is_warehouse_user, resolve_store_profile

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
        base_qs = (
            Product.objects.select_related("category", "seller", "seller__user")
            .prefetch_related("variants")
        )
        if is_warehouse_user(self.request.user):
            return base_qs
        profile = resolve_store_profile(self.request)
        if profile is None:
            return Product.objects.none()
        return base_qs.filter(seller=profile)

    def perform_create(self, serializer):
        store_profile = resolve_store_profile(
            self.request, create_for_authenticated=True
        )
        serializer.save(seller=store_profile)


class ProductVariantViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVariantSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        base_qs = ProductVariant.objects.select_related(
            "product", "product__seller"
        )
        if is_warehouse_user(self.request.user):
            return base_qs
        profile = resolve_store_profile(self.request)
        if profile is None:
            return ProductVariant.objects.none()
        return base_qs.filter(product__seller=profile)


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

        category_default_rate = None
        category_id = data.get("category")
        if category_id:
            cat = Category.objects.filter(pk=category_id).first()
            if cat is not None:
                category_default_rate = cat.default_commission_rate

        breakdown = calculate_product_pricing(
            base_seller_price=data["base_seller_price"],
            offer_price=data.get("offer_price", 0),
            affiliate_fee=data.get("affiliate_fee", 0),
            platform_commission_rate=data.get("platform_commission_rate"),
            category_default_rate=category_default_rate,
        )
        return Response(
            {
                "base_seller_price": breakdown.base_seller_price,
                "base_price": breakdown.base_seller_price,
                "platform_commission_rate": breakdown.platform_commission_rate,
                "platform_commission_amount": breakdown.platform_commission_amount,
                "net_seller_payout": breakdown.net_seller_payout,
                "net_seller_percentage": breakdown.net_seller_percentage,
                "offer_price": breakdown.offer_price,
                "affiliate_fee": breakdown.affiliate_fee,
                "targetolog_bonus": breakdown.affiliate_fee,
                "direct_customer_price": breakdown.direct_customer_price,
                "final_customer_price": breakdown.final_customer_price,
            },
            status=status.HTTP_200_OK,
        )
