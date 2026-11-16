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
    offer_price: Decimal
    final_customer_price: Decimal


def determine_commission_rate(
    base_seller_price: Decimal,
    category_default_rate: Decimal | None = None,
) -> Decimal:
    """
    Determine platform commission rate based on BaseMarket UZS price tiers:
    - Under 150,000 UZS -> 14.00%
    - 150,000 to 499,999.99 UZS -> 12.00%
    - 500,000 UZS and above -> 10.00%
    If a category defines a custom non-default rate, use it when price is under 150,000 UZS
    or fallback cleanly to the tiered rate.
    """
    price = Decimal(base_seller_price)
    if price < TIER_LOW_THRESHOLD:
        if category_default_rate is not None:
            return Decimal(category_default_rate).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        return Decimal("14.00")
    if price < TIER_HIGH_THRESHOLD:
        return Decimal("12.00")
    return Decimal("10.00")


def calculate_product_pricing(
    base_seller_price: Decimal | int | float | str,
    offer_price: Decimal | int | float | str = Decimal("0.00"),
    platform_commission_rate: Decimal | int | float | str | None = None,
    category_default_rate: Decimal | None = None,
) -> PricingBreakdown:
    """
    Calculate BaseMarket seller payout and final customer price.

    - base_seller_price: Seller's listed product price before CPA offer fee.
    - platform_commission_rate: Percentage deducted from base_seller_price.
    - net_seller_payout: base_seller_price - platform_commission_amount.
    - offer_price: CPA/targetolog commission added onto the customer price.
    - final_customer_price: base_seller_price + offer_price.
    """
    base_price = Decimal(str(base_seller_price)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    cpa_offer = Decimal(str(offer_price or "0.00")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    if base_price < Decimal("0.00"):
        raise ValueError("base_seller_price cannot be negative.")
    if cpa_offer < Decimal("0.00"):
        raise ValueError("offer_price cannot be negative.")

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
    final_price = (base_price + cpa_offer).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )

    return PricingBreakdown(
        base_seller_price=base_price,
        platform_commission_rate=rate,
        platform_commission_amount=commission_amount,
        net_seller_payout=net_payout,
        offer_price=cpa_offer,
        final_customer_price=final_price,
    )
