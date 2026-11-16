from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from .models import StoreProfile

User = get_user_model()


class StoreProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreProfile
        fields = [
            "id",
            "store_name",
            "slug",
            "legal_company_name",
            "inn_pinfl",
            "external_lider_seller_id",
            "rating",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "slug", "rating", "created_at", "updated_at"]


class UserProfileSerializer(serializers.ModelSerializer):
    store_profile = StoreProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "phone_number",
            "role",
            "is_verified_seller",
            "store_profile",
        ]
        read_only_fields = ["id", "role", "is_verified_seller"]


class SellerRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    store_name = serializers.CharField(write_only=True, max_length=150)
    legal_company_name = serializers.CharField(
        write_only=True, max_length=255, required=False, allow_blank=True
    )
    inn_pinfl = serializers.CharField(
        write_only=True, max_length=20, required=False, allow_blank=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "phone_number",
            "store_name",
            "legal_company_name",
            "inn_pinfl",
        ]
        read_only_fields = ["id"]

    @transaction.atomic
    def create(self, validated_data):
        from finance.models import SellerBalance

        store_name = validated_data.pop("store_name")
        legal_company_name = validated_data.pop("legal_company_name", "")
        inn_pinfl = validated_data.pop("inn_pinfl", "")
        password = validated_data.pop("password")

        user = User.objects.create_user(
            password=password,
            role=User.Role.SELLER,
            **validated_data,
        )
        store_profile = StoreProfile.objects.create(
            user=user,
            store_name=store_name,
            legal_company_name=legal_company_name,
            inn_pinfl=inn_pinfl,
        )
        SellerBalance.objects.create(seller=store_profile)
        return user
