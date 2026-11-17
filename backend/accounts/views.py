from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from finance.models import SellerBalance

from .authentication import (
    REFRESH_COOKIE_NAME,
    clear_jwt_cookies,
    set_jwt_cookies,
)
from .models import StoreProfile
from .serializers import (
    SellerLoginSerializer,
    SellerRegistrationSerializer,
    StoreProfileSerializer,
    UserProfileSerializer,
)


def _ensure_seller_store_and_balance(user) -> StoreProfile:
    profile, _ = StoreProfile.objects.get_or_create(
        user=user,
        defaults={"store_name": f"{user.username} Store"},
    )
    SellerBalance.objects.get_or_create(seller=profile)
    return profile


class SellerRegisterView(generics.CreateAPIView):
    """Public registration endpoint for onboarding a new B2B Seller & Store."""

    serializer_class = SellerRegistrationSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        _ensure_seller_store_and_balance(user)

        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)

        response = Response(
            {
                "access": access_token,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )
        return set_jwt_cookies(response, access_token, refresh_token)


class SellerLoginView(APIView):
    """Public login endpoint setting HttpOnly JWT cookies and returning in-memory access token."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = SellerLoginSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        _ensure_seller_store_and_balance(user)

        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)

        response = Response(
            {
                "access": access_token,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        return set_jwt_cookies(response, access_token, refresh_token)


class SellerLogoutView(APIView):
    """Clear HttpOnly JWT cookies and end the seller session."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        response = Response(
            {"detail": "Tizimdan muvaffaqiyatli chiqildi."},
            status=status.HTTP_200_OK,
        )
        return clear_jwt_cookies(response)


class CookieTokenRefreshView(APIView):
    """Refresh access token using either request body or HttpOnly refresh_token cookie."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        raw_refresh = request.data.get("refresh") or request.COOKIES.get(
            REFRESH_COOKIE_NAME
        )
        if not raw_refresh:
            return Response(
                {"detail": "Refresh token topilmadi."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            refresh = RefreshToken(raw_refresh)
            access_token = str(refresh.access_token)
        except (InvalidToken, TokenError):
            response = Response(
                {"detail": "Refresh token yaroqsiz yoki muddati tugagan."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_jwt_cookies(response)

        response = Response({"access": access_token}, status=status.HTTP_200_OK)
        return set_jwt_cookies(response, access_token)


class CurrentSellerView(APIView):
    """Retrieve the authenticated user and associated StoreProfile."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        _ensure_seller_store_and_balance(request.user)
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class StoreProfileDetailView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the authenticated seller's StoreProfile."""

    serializer_class = StoreProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return _ensure_seller_store_and_balance(self.request.user)
