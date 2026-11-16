from django.urls import path

from .views import (
    LiderSyncStatusView,
    LiderWebhookView,
    PullLiderProductsView,
    PushLiderProductView,
    PushLiderStockView,
)

urlpatterns = [
    path("status/", LiderSyncStatusView.as_view(), name="lider-sync-status"),
    path("pull-products/", PullLiderProductsView.as_view(), name="lider-pull-products"),
    path("push-product/<int:product_id>/", PushLiderProductView.as_view(), name="lider-push-product"),
    path("push-stock/", PushLiderStockView.as_view(), name="lider-push-stock"),
    path("webhook/", LiderWebhookView.as_view(), name="lider-webhook"),
]
