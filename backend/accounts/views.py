from drf_spectacular.utils import extend_schema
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
    AuthTokenResponseSerializer,
    DetailMessageSerializer,
    LoginSerializer,
    LogoutRequestSerializer,
    RegisterSerializer,
    StoreProfileSerializer,
    TokenRefreshRequestSerializer,
    TokenRefreshResponseSerializer,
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

    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        request=RegisterSerializer,
        responses={201: AuthTokenResponseSerializer},
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)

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
                "refresh": refresh_token,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )
        return set_jwt_cookies(response, access_token, refresh_token)


class SellerLoginView(APIView):
    """Public login endpoint setting HttpOnly JWT cookies and returning access & refresh tokens."""

    serializer_class = LoginSerializer
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        request=LoginSerializer,
        responses={200: AuthTokenResponseSerializer},
    )
    def post(self, request):
        serializer = LoginSerializer(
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
                "refresh": refresh_token,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        return set_jwt_cookies(response, access_token, refresh_token)


class SellerLogoutView(APIView):
    """Clear HttpOnly JWT cookies and end the seller session."""

    serializer_class = LogoutRequestSerializer
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        request=LogoutRequestSerializer,
        responses={200: DetailMessageSerializer},
    )
    def post(self, request):
        response = Response(
            {"detail": "Tizimdan muvaffaqiyatli chiqildi."},
            status=status.HTTP_200_OK,
        )
        return clear_jwt_cookies(response)


class CookieTokenRefreshView(APIView):
    """Refresh access token using either request body or HttpOnly refresh_token cookie."""

    serializer_class = TokenRefreshRequestSerializer
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        request=TokenRefreshRequestSerializer,
        responses={
            200: TokenRefreshResponseSerializer,
            401: DetailMessageSerializer,
        },
    )
    def post(self, request):
        body_refresh = (
            (request.data.get("refresh") or "").strip()
            if hasattr(request.data, "get")
            else ""
        )
        cookie_refresh = (request.COOKIES.get(REFRESH_COOKIE_NAME) or "").strip()
        raw_refresh = body_refresh or cookie_refresh
        if not raw_refresh:
            return Response(
                {"detail": "Refresh token topilmadi."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            refresh = RefreshToken(raw_refresh)
            access_token = str(refresh.access_token)
            refresh_token = str(refresh)
        except (InvalidToken, TokenError):
            response = Response(
                {"detail": "Refresh token yaroqsiz yoki muddati tugagan."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_jwt_cookies(response)

        response = Response(
            {
                "access": access_token,
                "refresh": refresh_token,
            },
            status=status.HTTP_200_OK,
        )
        return set_jwt_cookies(response, access_token, refresh_token)


class CurrentSellerView(APIView):
    """Retrieve the authenticated user and associated StoreProfile."""

    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        responses={200: UserProfileSerializer},
    )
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

    @extend_schema(
        responses={200: StoreProfileSerializer},
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        request=StoreProfileSerializer,
        responses={200: StoreProfileSerializer},
    )
    def put(self, request, *args, **kwargs):
        return super().put(request, *args, **kwargs)

    @extend_schema(
        request=StoreProfileSerializer,
        responses={200: StoreProfileSerializer},
    )
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)
