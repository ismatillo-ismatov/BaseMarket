from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

api_v1_patterns = [
    path("accounts/", include(("accounts.urls", "accounts"), namespace="v1-accounts")),
    path("catalog/", include(("catalog.urls", "catalog"), namespace="v1-catalog")),
    path("warehouse/", include(("warehouse.urls", "warehouse"), namespace="v1-warehouse")),
    path("finance/", include(("finance.urls", "finance"), namespace="v1-finance")),
    path("sync/", include(("services.urls", "services"), namespace="v1-sync")),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    # OpenAPI / Swagger
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Core API (matches VITE_API_URL=http://localhost:8001/api)
    path("api/accounts/", include("accounts.urls")),
    path("api/catalog/", include("catalog.urls")),
    path("api/warehouse/", include("warehouse.urls")),
    path("api/finance/", include("finance.urls")),
    path("api/sync/", include("services.urls")),
    # Backward-compatible /api/v1/ prefix
    path("api/v1/", include(api_v1_patterns)),
]
