from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import StoreProfile
from catalog.models import Category, Product, ProductVariant
from warehouse.models import StockMovement

User = get_user_model()


class CatalogOfferCalculatorAndQuickPriceTests(APITestCase):
    def setUp(self):
        self.seller_user = User.objects.create_user(
            username="catalog_seller",
            email="catalog_seller@test.uz",
            password="Password123!",
            role=User.Role.SELLER,
        )
        self.store = StoreProfile.objects.create(
            user=self.seller_user,
            store_name="Catalog Test Store",
        )
        self.category = Category.objects.create(
            name="Maishiy texnika",
            default_commission_rate=Decimal("14.00"),
        )
        self.client.force_authenticate(user=self.seller_user)

    def test_calculate_price_endpoint_with_category_and_affiliate_fee(self):
        res = self.client.post(
            "/api/catalog/calculate-price/",
            {
                "base_seller_price": "250000.00",
                "affiliate_fee": "35000.00",
                "category": self.category.id,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(str(res.data["platform_commission_rate"])), Decimal("14.00"))
        self.assertEqual(Decimal(str(res.data["platform_commission_amount"])), Decimal("35000.00"))
        self.assertEqual(Decimal(str(res.data["net_seller_payout"])), Decimal("215000.00"))
        self.assertEqual(Decimal(str(res.data["net_seller_percentage"])), Decimal("86.00"))
        self.assertEqual(Decimal(str(res.data["direct_customer_price"])), Decimal("250000.00"))
        self.assertEqual(Decimal(str(res.data["final_customer_price"])), Decimal("285000.00"))

    def test_create_and_patch_product_price_and_affiliate_fee(self):
        create_res = self.client.post(
            "/api/catalog/products/",
            {
                "title": "Samsung Galaxy A55",
                "mxik_code": "08517120001000000",
                "category": self.category.id,
                "base_seller_price": "300000.00",
                "affiliate_fee": "40000.00",
                "variants": [
                    {"sku_code": "BM-A55-BLK-128", "color": "Qora", "size": "128GB"}
                ],
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        product_id = create_res.data["id"]
        self.assertEqual(Decimal(str(create_res.data["affiliate_fee"])), Decimal("40000.00"))
        self.assertEqual(Decimal(str(create_res.data["direct_customer_price"])), Decimal("300000.00"))
        self.assertEqual(Decimal(str(create_res.data["final_customer_price"])), Decimal("340000.00"))
        self.assertEqual(Decimal(str(create_res.data["net_seller_payout"])), Decimal("258000.00"))

        # Quick price update via PATCH /api/catalog/products/<id>/
        patch_res = self.client.patch(
            f"/api/catalog/products/{product_id}/",
            {
                "base_seller_price": "400000.00",
                "affiliate_fee": "50000.00",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(str(patch_res.data["base_seller_price"])), Decimal("400000.00"))
        self.assertEqual(Decimal(str(patch_res.data["affiliate_fee"])), Decimal("50000.00"))
        self.assertEqual(Decimal(str(patch_res.data["direct_customer_price"])), Decimal("400000.00"))
        self.assertEqual(Decimal(str(patch_res.data["final_customer_price"])), Decimal("450000.00"))
        self.assertEqual(Decimal(str(patch_res.data["net_seller_payout"])), Decimal("344000.00"))

    def test_stock_movements_filtered_by_product(self):
        p1 = Product.objects.create(
            seller=self.store,
            category=self.category,
            title="Product 1",
            mxik_code="08517120001000001",
            base_seller_price=Decimal("100000.00"),
            affiliate_fee=Decimal("10000.00"),
        )
        v1 = ProductVariant.objects.create(product=p1, sku_code="P1-SKU", in_stock=15)
        StockMovement.objects.create(
            variant=v1,
            movement_type=StockMovement.MovementType.INVOICE_IN,
            quantity_change=15,
            stock_before=0,
            stock_after=15,
            reference_id="KN-TEST-01",
        )

        p2 = Product.objects.create(
            seller=self.store,
            category=self.category,
            title="Product 2",
            mxik_code="08517120001000002",
            base_seller_price=Decimal("200000.00"),
        )
        v2 = ProductVariant.objects.create(product=p2, sku_code="P2-SKU", in_stock=5)
        StockMovement.objects.create(
            variant=v2,
            movement_type=StockMovement.MovementType.INVOICE_IN,
            quantity_change=5,
            stock_before=0,
            stock_after=5,
            reference_id="KN-TEST-02",
        )

        res = self.client.get(f"/api/warehouse/movements/?product={p1.id}")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        items = res.data if isinstance(res.data, list) else res.data["results"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["sku_code"], "P1-SKU")
        self.assertEqual(items[0]["product"], p1.id)
