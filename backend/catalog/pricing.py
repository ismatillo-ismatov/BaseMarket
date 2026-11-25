from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

TWO_PLACES = Decimal("0.01")
TIER_LOW_THRESHOLD = Decimal("150000.00")
TIER_HIGH_THRESHOLD = Decimal("500000.00")


@dataclass(frozen=True)
class PricingBreakdown:
    base_seller_price: Decimal
    platform_commission_rate: Decimal
    platform_commission_amount: Decimal
    net_seller_payout: Decimal
    net_seller_percentage: Decimal
    offer_price: Decimal
    affiliate_fee: Decimal
    direct_customer_price: Decimal
    final_customer_price: Decimal


def determine_commission_rate(
    base_seller_price: Decimal,
    category_default_rate: Decimal | None = None,
) -> Decimal:
    """
    Determine platform commission rate based on category rate or BaseMarket UZS price tiers:
    - If a category is selected and has a default_commission_rate, use it directly.
    - Otherwise fallback to UZS price tiers:
      - Under 150,000 UZS -> 14.00%
      - 150,000 to 499,999.99 UZS -> 12.00%
      - 500,000 UZS and above -> 10.00%
    """
    if category_default_rate is not None:
        return Decimal(category_default_rate).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    price = Decimal(base_seller_price)
    if price < TIER_LOW_THRESHOLD:
        return Decimal("14.00")
    if price < TIER_HIGH_THRESHOLD:
        return Decimal("12.00")
    return Decimal("10.00")


def calculate_product_pricing(
    base_seller_price: Decimal | int | float | str,
    offer_price: Decimal | int | float | str = Decimal("0.00"),
    affiliate_fee: Decimal | int | float | str | None = None,
    platform_commission_rate: Decimal | int | float | str | None = None,
    category_default_rate: Decimal | None = None,
) -> PricingBreakdown:
    """
    Calculate BaseMarket seller payout, direct price, and referral/target customer price.

    - base_seller_price: Seller's base product price (also direct customer price).
    - platform_commission_rate: Percentage deducted from base_seller_price.
    - net_seller_payout: base_seller_price - platform_commission_amount.
    - net_seller_percentage: 100 - platform_commission_rate.
    - affiliate_fee / offer_price: Admin/Targetolog bonus added onto the referral customer price.
    - direct_customer_price: base_seller_price (customer price without affiliate/targetolog fee).
    - final_customer_price: base_seller_price + affiliate_fee (customer price via target/referral).
    """
    base_price = Decimal(str(base_seller_price)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    raw_cpa = affiliate_fee if affiliate_fee is not None else (offer_price or "0.00")
    cpa_offer = Decimal(str(raw_cpa)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    if base_price < Decimal("0.00"):
        raise ValueError("base_seller_price cannot be negative.")
    if cpa_offer < Decimal("0.00"):
        raise ValueError("affiliate_fee / offer_price cannot be negative.")

    if platform_commission_rate is not None:
        rate = Decimal(str(platform_commission_rate)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    else:
        rate = determine_commission_rate(base_price, category_default_rate=category_default_rate)

    if rate < Decimal("0.00") or rate > Decimal("100.00"):
        raise ValueError("platform_commission_rate must be between 0 and 100.")

    commission_amount = (base_price * rate / Decimal("100")).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )
    net_payout = (base_price - commission_amount).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )
    net_percentage = (Decimal("100.00") - rate).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )
    direct_price = base_price
    final_price = (base_price + cpa_offer).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )

    return PricingBreakdown(
        base_seller_price=base_price,
        platform_commission_rate=rate,
        platform_commission_amount=commission_amount,
        net_seller_payout=net_payout,
        net_seller_percentage=net_percentage,
        offer_price=cpa_offer,
        affiliate_fee=cpa_offer,
        direct_customer_price=direct_price,
        final_customer_price=final_price,
    )
