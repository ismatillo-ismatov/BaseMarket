from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import StoreProfile
from .serializers import (
    SellerRegistrationSerializer,
    StoreProfileSerializer,
    UserProfileSerializer,
)


class SellerRegisterView(generics.CreateAPIView):
    """Public registration endpoint for onboarding a new B2B Seller & Store."""

    serializer_class = SellerRegistrationSerializer
    permission_classes = [permissions.AllowAny]


class CurrentSellerView(APIView):
    """Retrieve the authenticated user and associated StoreProfile."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class StoreProfileDetailView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the authenticated seller's StoreProfile."""

    serializer_class = StoreProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        profile, _ = StoreProfile.objects.get_or_create(
            user=self.request.user,
            defaults={"store_name": f"{self.request.user.username} Store"},
        )
        return profile
