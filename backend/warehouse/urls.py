from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    DeficitForecastViewSet,
    StockInInvoiceViewSet,
    StockMovementViewSet,
)

router = DefaultRouter()
router.register("invoices", StockInInvoiceViewSet, basename="stock-invoice")
router.register("movements", StockMovementViewSet, basename="stock-movement")
router.register("deficit-forecasts", DeficitForecastViewSet, basename="deficit-forecast")

urlpatterns = [
    path("", include(router.urls)),
]
