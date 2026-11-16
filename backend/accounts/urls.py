from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import CurrentSellerView, SellerRegisterView, StoreProfileDetailView

urlpatterns = [
    path("register/", SellerRegisterView.as_view(), name="seller-register"),
    path("token/", TokenObtainPairView.as_view(), name="token-obtain-pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("me/", CurrentSellerView.as_view(), name="current-seller"),
    path("store/", StoreProfileDetailView.as_view(), name="store-profile"),
]
