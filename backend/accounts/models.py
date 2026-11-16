from decimal import Decimal
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify


class User(AbstractUser):
    """Custom BaseMarket user supporting sellers, warehouse managers, and admins."""

    class Role(models.TextChoices):
        SELLER = "SELLER", "Seller"
        WAREHOUSE_MANAGER = "WAREHOUSE_MANAGER", "Warehouse Manager"
        ADMIN = "ADMIN", "Platform Admin"

    email = models.EmailField(unique=True)
    phone_number = models.CharField(max_length=20, blank=True)
    role = models.CharField(
        max_length=24,
        choices=Role.choices,
        default=Role.SELLER,
    )
    is_verified_seller = models.BooleanField(default=False)

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["email"]

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class StoreProfile(models.Model):
    """B2B Seller store metadata, legal info, and external Lider_crm mapping."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="store_profile",
    )
    store_name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, blank=True)
    legal_company_name = models.CharField(max_length=255, blank=True)
    inn_pinfl = models.CharField(
        max_length=20,
        blank=True,
        help_text="Legal entity INN (9 digits) or individual entrepreneur PINFL (14 digits).",
    )
    external_lider_seller_id = models.CharField(
        max_length=128,
        null=True,
        blank=True,
        db_index=True,
        help_text="Mapped seller/supplier identifier in Lider_crm.",
    )
    rating = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        default=Decimal("5.00"),
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("5.00"))],
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            base_slug = slugify(self.store_name) or f"store-{self.user_id}"
            candidate = base_slug
            counter = 1
            while StoreProfile.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate = f"{base_slug}-{counter}"
                counter += 1
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.store_name
