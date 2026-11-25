from decimal import Decimal
import re
import uuid

from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from django.utils.text import slugify

from .pricing import calculate_product_pricing


class Category(models.Model):
    """Product category with default platform commission percentage and Lider_crm mapping."""

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, blank=True)
    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="children",
    )
    default_commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("14.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    external_lider_category_id = models.CharField(
        max_length=128,
        null=True,
        blank=True,
        db_index=True,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "Categories"
        ordering = ["name"]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            base_slug = slugify(self.name) or f"cat-{uuid.uuid4().hex[:6]}"
            candidate = base_slug
            counter = 1
            while Category.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate = f"{base_slug}-{counter}"
                counter += 1
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Product(models.Model):
    """B2B Seller product with 17-digit MXIK code, Lider_crm sync ID, and Offer pricing."""

    class SyncStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Sync"
        SYNCED = "SYNCED", "Synced"
        FAILED = "FAILED", "Sync Failed"

    seller = models.ForeignKey(
        "accounts.StoreProfile",
        on_delete=models.CASCADE,
        related_name="products",
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    mxik_code = models.CharField(
        max_length=17,
        validators=[
            RegexValidator(
                regex=r"^\d{17}$",
                message="MXIK code must be exactly 17 numeric digits.",
            )
        ],
        help_text="17-digit Uzbekistan national MXIK (IKPU) classification code.",
    )
    external_lider_id = models.CharField(
        max_length=128,
        null=True,
        blank=True,
        db_index=True,
        help_text="Product identifier in Lider_crm.",
    )

    # Pricing & Offer Calculator Fields (UZS)
    base_seller_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    platform_commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        blank=True,
        validators=[MinValueValidator(Decimal("0.00"))],
        help_text="Platform commission % (auto-tiered if omitted: 14% under 150,000 UZS).",
    )
    offer_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
        help_text="CPA / targetolog commission added to reach final customer price.",
    )
    affiliate_fee = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
        help_text="Admin / Targetolog haqi (affiliate bonus) added to reach referral customer price.",
    )
    net_seller_payout = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        editable=False,
        default=Decimal("0.00"),
    )
    final_customer_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        editable=False,
        default=Decimal("0.00"),
    )

    sync_status = models.CharField(
        max_length=16,
        choices=SyncStatus.choices,
        default=SyncStatus.PENDING,
    )
    last_synced_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def platform_commission_amount(self) -> Decimal:
        base = Decimal(str(self.base_seller_price or "0.00"))
        rate = Decimal(str(self.platform_commission_rate or "0.00"))
        return (base * rate / Decimal("100")).quantize(Decimal("0.01"))

    @property
    def net_seller_percentage(self) -> Decimal:
        rate = Decimal(str(self.platform_commission_rate or "0.00"))
        return (Decimal("100.00") - rate).quantize(Decimal("0.01"))

    @property
    def direct_customer_price(self) -> Decimal:
        return Decimal(str(self.base_seller_price or "0.00")).quantize(Decimal("0.01"))

    def recalculate_pricing(self) -> None:
        category_rate = self.category.default_commission_rate if self.category else None
        # Keep affiliate_fee and offer_price synchronized
        aff_val = Decimal(str(self.affiliate_fee or "0.00"))
        off_val = Decimal(str(self.offer_price or "0.00"))
        if self.pk is None and aff_val == Decimal("0.00") and off_val > Decimal("0.00"):
            cpa_fee = off_val
        else:
            cpa_fee = aff_val

        breakdown = calculate_product_pricing(
            base_seller_price=self.base_seller_price,
            offer_price=cpa_fee,
            affiliate_fee=cpa_fee,
            platform_commission_rate=self.platform_commission_rate,
            category_default_rate=category_rate,
        )
        self.base_seller_price = breakdown.base_seller_price
        self.platform_commission_rate = breakdown.platform_commission_rate
        self.offer_price = breakdown.offer_price
        self.affiliate_fee = breakdown.affiliate_fee
        self.net_seller_payout = breakdown.net_seller_payout
        self.final_customer_price = breakdown.final_customer_price

    def save(self, *args, **kwargs) -> None:
        is_existing = self.pk is not None
        update_fields = kwargs.get("update_fields")
        skip_sync = bool(getattr(self, "_skip_outbound_sync", False))
        sync_trigger_fields = {
            "title",
            "base_seller_price",
            "affiliate_fee",
            "offer_price",
            "final_customer_price",
            "is_active",
        }
        should_sync = (
            is_existing
            and not skip_sync
            and (update_fields is None or bool(set(update_fields) & sync_trigger_fields))
        )
        if update_fields is None or bool(
            set(update_fields)
            & {
                "base_seller_price",
                "affiliate_fee",
                "offer_price",
                "platform_commission_rate",
                "category",
                "category_id",
            }
        ):
            self.recalculate_pricing()
        super().save(*args, **kwargs)
        if should_sync and self.pk:
            from services.tasks import schedule_product_sync_on_commit

            schedule_product_sync_on_commit(self.pk)

    def __str__(self) -> str:
        return f"{self.title} [{self.mxik_code}]"


class ProductVariant(models.Model):
    """Concrete SKU variant (color/size) with warehouse stock buckets."""

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="variants",
    )
    sku_code = models.CharField(max_length=64, unique=True, blank=True)
    color = models.CharField(max_length=64, blank=True)
    size = models.CharField(max_length=64, blank=True)
    barcode = models.CharField(max_length=64, blank=True)
    in_stock = models.PositiveIntegerField(default=0)
    in_transit = models.PositiveIntegerField(default=0)
    reserved = models.PositiveIntegerField(default=0)
    external_lider_sku_id = models.CharField(
        max_length=128,
        null=True,
        blank=True,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sku_code"]

    @property
    def sellable_stock(self) -> int:
        return max(0, self.in_stock - self.reserved)

    def _generate_sku_code(self) -> str:
        def _clean_token(value: str, fallback: str) -> str:
            cleaned = re.sub(r"[^A-Z0-9]", "", value.upper())
            return (cleaned[:4] or fallback)

        prod_part = f"P{self.product_id or 0}"
        color_part = _clean_token(self.color, "STD")
        size_part = _clean_token(self.size, "ONE")
        suffix = uuid.uuid4().hex[:6].upper()
        return f"BM-{prod_part}-{color_part}-{size_part}-{suffix}"

    def save(self, *args, **kwargs) -> None:
        is_new = self.pk is None
        update_fields = kwargs.get("update_fields")
        skip_sync = bool(getattr(self, "_skip_outbound_sync", False))
        should_sync = is_new
        if not is_new and not skip_sync:
            if update_fields is not None:
                should_sync = bool(set(update_fields) & {"in_stock", "sku_code"})
            else:
                prev = (
                    ProductVariant.objects.filter(pk=self.pk)
                    .values("in_stock", "sku_code")
                    .first()
                )
                if prev is not None and (
                    prev["in_stock"] != self.in_stock or prev["sku_code"] != self.sku_code
                ):
                    should_sync = True

        if not self.sku_code:
            candidate = self._generate_sku_code()
            while ProductVariant.objects.filter(sku_code=candidate).exclude(pk=self.pk).exists():
                candidate = self._generate_sku_code()
            self.sku_code = candidate
        super().save(*args, **kwargs)
        if should_sync and not skip_sync and self.pk:
            from services.tasks import schedule_variant_sync_on_commit

            schedule_variant_sync_on_commit(self.pk)

    def __str__(self) -> str:
        return f"{self.sku_code} ({self.product.title})"
