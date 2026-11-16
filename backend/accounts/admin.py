from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import StoreProfile, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "role", "is_verified_seller", "is_staff")
    list_filter = ("role", "is_verified_seller", "is_staff", "is_active")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("BaseMarket Role & Contact", {"fields": ("role", "phone_number", "is_verified_seller")}),
    )


@admin.register(StoreProfile)
class StoreProfileAdmin(admin.ModelAdmin):
    list_display = ("store_name", "user", "inn_pinfl", "external_lider_seller_id", "rating", "is_active")
    search_fields = ("store_name", "slug", "inn_pinfl", "external_lider_seller_id")
    list_filter = ("is_active",)
