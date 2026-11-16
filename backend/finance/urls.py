from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BalanceTransactionViewSet,
    PayoutRequestViewSet,
    SellerBalanceView,
)

router = DefaultRouter()
router.register("transactions", BalanceTransactionViewSet, basename="balance-transaction")
router.register("payouts", PayoutRequestViewSet, basename="payout-request")

urlpatterns = [
    path("balance/", SellerBalanceView.as_view(), name="seller-balance"),
    path("", include(router.urls)),
]
