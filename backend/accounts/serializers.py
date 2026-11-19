from django.contrib.auth import authenticate, get_user_model
from django.db import transaction
from rest_framework import serializers

from .models import StoreProfile
from .selectors import is_warehouse_user

User = get_user_model()



class StoreProfileSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="store_name", read_only=True)

    class Meta:
        model = StoreProfile
        fields = [
            "id",
            "store_name",
            "shop_name",
            "slug",
            "legal_company_name",
            "inn_pinfl",
            "external_lider_seller_id",
            "rating",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "shop_name", "slug", "rating", "created_at", "updated_at"]


class UserProfileSerializer(serializers.ModelSerializer):
    store_profile = StoreProfileSerializer(read_only=True)
    seller_profile = StoreProfileSerializer(source="store_profile", read_only=True)
    role = serializers.SerializerMethodField()
    is_staff = serializers.SerializerMethodField()
    is_warehouse_manager = serializers.SerializerMethodField()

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
            "is_staff",
            "is_superuser",
            "is_warehouse_manager",
            "is_verified_seller",
            "store_profile",
            "seller_profile",
        ]
        read_only_fields = [
            "id",
            "role",
            "is_staff",
            "is_superuser",
            "is_warehouse_manager",
            "is_verified_seller",
        ]

    def get_is_warehouse_manager(self, obj) -> bool:
        return is_warehouse_user(obj)

    def get_is_staff(self, obj) -> bool:
        return bool(obj.is_staff or is_warehouse_user(obj))

    def get_role(self, obj) -> str:
        if is_warehouse_user(obj) and obj.role == User.Role.SELLER:
            return User.Role.WAREHOUSE_MANAGER
        return obj.role


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(help_text="Foydalanuvchi nomi (username) yoki email manzili")
    password = serializers.CharField(write_only=True, help_text="Foydalanuvchi paroli")

    def validate(self, attrs):
        identifier = attrs.get("username", "").strip()
        password = attrs.get("password", "")

        username = identifier
        if "@" in identifier:
            matched_user = User.objects.filter(email__iexact=identifier).first()
            if matched_user:
                username = matched_user.username

        user = authenticate(
            request=self.context.get("request"),
            username=username,
            password=password,
        )
        if not user:
            raise serializers.ValidationError(
                {"detail": "Login yoki parol noto'g'ri."}
            )
        if not user.is_active:
            raise serializers.ValidationError(
                {"detail": "Foydalanuvchi hisobi faol emas."}
            )
        attrs["user"] = user
        return attrs


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    store_name = serializers.CharField(write_only=True, max_length=150, required=False)
    shop_name = serializers.CharField(write_only=True, max_length=150, required=False)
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
            "shop_name",
            "legal_company_name",
            "inn_pinfl",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        resolved_store_name = (
            attrs.get("store_name") or attrs.get("shop_name") or ""
        ).strip()
        if not resolved_store_name:
            raise serializers.ValidationError(
                {"store_name": "Do'kon nomini kiritish majburiy."}
            )
        attrs["resolved_store_name"] = resolved_store_name
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        from finance.models import SellerBalance

        validated_data.pop("store_name", None)
        validated_data.pop("shop_name", None)
        store_name = validated_data.pop("resolved_store_name")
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


class AuthTokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserProfileSerializer()


class TokenRefreshRequestSerializer(serializers.Serializer):
    refresh = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Refresh token (HttpOnly cookie yoki JSON body orqali yuboriladi)",
    )


class TokenRefreshResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()


class LogoutRequestSerializer(serializers.Serializer):
    refresh = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Ixtiyoriy refresh token",
    )


class DetailMessageSerializer(serializers.Serializer):
    detail = serializers.CharField()


# Backward-compatible aliases
SellerLoginSerializer = LoginSerializer
SellerRegistrationSerializer = RegisterSerializer
