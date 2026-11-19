from django.urls import path

from .views import (
    CookieTokenRefreshView,
    CurrentSellerView,
    SellerLoginView,
    SellerLogoutView,
    SellerRegisterView,
    StoreProfileDetailView,
)

urlpatterns = [
    path("login/", SellerLoginView.as_view(), name="seller-login"),
    path("register/", SellerRegisterView.as_view(), name="seller-register"),
    path("logout/", SellerLogoutView.as_view(), name="seller-logout"),
    path("refresh/", CookieTokenRefreshView.as_view(), name="seller-token-refresh"),
    path("me/", CurrentSellerView.as_view(), name="current-seller"),
    path("store/", StoreProfileDetailView.as_view(), name="store-profile"),
    # Standard JWT aliases
    path("token/", SellerLoginView.as_view(), name="token-obtain-pair"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="token-refresh"),
]
