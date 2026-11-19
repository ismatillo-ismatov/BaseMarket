from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import StoreProfile
from catalog.models import Category, Product, ProductVariant
from warehouse.models import StockInInvoice, StockInInvoiceItem, StockMovement

User = get_user_model()


class WarehouseApprovalWorkflowTests(APITestCase):
    def setUp(self):
        self.seller_user = User.objects.create_user(
            username="test_seller_1",
            email="seller1@test.uz",
            password="Password123!",
            role=User.Role.SELLER,
            is_staff=False,
        )
        self.seller_store = StoreProfile.objects.create(
            user=self.seller_user,
            store_name="Seller 1 Shop",
        )

        self.other_seller_user = User.objects.create_user(
            username="test_seller_2",
            email="seller2@test.uz",
            password="Password123!",
            role=User.Role.SELLER,
            is_staff=False,
        )
        self.other_seller_store = StoreProfile.objects.create(
            user=self.other_seller_user,
            store_name="Seller 2 Shop",
        )

        self.warehouse_user = User.objects.create_user(
            username="test_omborchi",
            email="omborchi@test.uz",
            password="Password123!",
            role=User.Role.WAREHOUSE_MANAGER,
            is_staff=True,
        )

        self.category = Category.objects.create(
            name="Electronics",
            default_commission_rate=Decimal("10.00"),
        )
        self.product = Product.objects.create(
            seller=self.seller_store,
            category=self.category,
            title="Smart Watch X1",
            mxik_code="08517120001000000",
            base_seller_price=Decimal("100000.00"),
            offer_price=Decimal("20000.00"),
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            sku_code="SW-X1-BLK",
            in_stock=10,
        )

        self.other_product = Product.objects.create(
            seller=self.other_seller_store,
            category=self.category,
            title="Headphones Y2",
            mxik_code="08518300001000000",
            base_seller_price=Decimal("50000.00"),
            offer_price=Decimal("10000.00"),
        )
        self.other_variant = ProductVariant.objects.create(
            product=self.other_product,
            sku_code="HP-Y2-WHT",
            in_stock=5,
        )

        self.invoice_1 = StockInInvoice.objects.create(
            seller=self.seller_store,
            status=StockInInvoice.Status.SUBMITTED,
        )
        self.item_1 = StockInInvoiceItem.objects.create(
            invoice=self.invoice_1,
            variant=self.variant,
            declared_quantity=25,
        )

        self.invoice_2 = StockInInvoice.objects.create(
            seller=self.other_seller_store,
            status=StockInInvoice.Status.SUBMITTED,
        )
        self.item_2 = StockInInvoiceItem.objects.create(
            invoice=self.invoice_2,
            variant=self.other_variant,
            declared_quantity=15,
        )

    def test_me_endpoint_returns_role_and_is_staff_flags(self):
        self.client.force_authenticate(user=self.seller_user)
        seller_res = self.client.get("/api/v1/accounts/me/")
        self.assertEqual(seller_res.status_code, status.HTTP_200_OK)
        self.assertEqual(seller_res.data["role"], "SELLER")
        self.assertFalse(seller_res.data["is_staff"])
        self.assertFalse(seller_res.data["is_warehouse_manager"])

        self.client.force_authenticate(user=self.warehouse_user)
        wh_res = self.client.get("/api/v1/accounts/me/")
        self.assertEqual(wh_res.status_code, status.HTTP_200_OK)
        self.assertEqual(wh_res.data["role"], "WAREHOUSE_MANAGER")
        self.assertTrue(wh_res.data["is_staff"])
        self.assertTrue(wh_res.data["is_warehouse_manager"])

    def test_invoice_visibility_seller_vs_warehouse_manager(self):
        self.client.force_authenticate(user=self.seller_user)
        seller_res = self.client.get("/api/warehouse/invoices/")
        self.assertEqual(seller_res.status_code, status.HTTP_200_OK)
        results = (
            seller_res.data
            if isinstance(seller_res.data, list)
            else seller_res.data["results"]
        )
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], self.invoice_1.id)

        self.client.force_authenticate(user=self.warehouse_user)
        wh_res = self.client.get("/api/warehouse/invoices/")
        self.assertEqual(wh_res.status_code, status.HTTP_200_OK)
        wh_results = (
            wh_res.data
            if isinstance(wh_res.data, list)
            else wh_res.data["results"]
        )
        self.assertGreaterEqual(len(wh_results), 2)

    def test_seller_gets_403_on_accept_and_reject(self):
        self.client.force_authenticate(user=self.seller_user)
        accept_res = self.client.post(
            f"/api/warehouse/invoices/{self.invoice_1.id}/accept/",
            {"items": [{"id": self.item_1.id, "accepted_quantity": 25}]},
            format="json",
        )
        self.assertEqual(accept_res.status_code, status.HTTP_403_FORBIDDEN)

        reject_res = self.client.post(
            f"/api/warehouse/invoices/{self.invoice_1.id}/reject/",
            {"notes": "Not allowed"},
            format="json",
        )
        self.assertEqual(reject_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_warehouse_manager_accepts_invoice_with_custom_accepted_quantity(self):
        self.client.force_authenticate(user=self.warehouse_user)
        res = self.client.post(
            f"/api/warehouse/invoices/{self.invoice_1.id}/accept/",
            {
                "notes": "20 dona sifatli qabul qilindi",
                "items": [{"id": self.item_1.id, "accepted_quantity": 20}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.invoice_1.refresh_from_db()
        self.item_1.refresh_from_db()
        self.variant.refresh_from_db()

        self.assertEqual(self.invoice_1.status, StockInInvoice.Status.ACCEPTED)
        self.assertIsNotNone(self.invoice_1.accepted_at)
        self.assertEqual(self.invoice_1.accepted_by, self.warehouse_user)
        self.assertEqual(self.item_1.accepted_quantity, 20)
        self.assertEqual(self.variant.in_stock, 30)  # 10 + 20

        movement = StockMovement.objects.filter(
            invoice=self.invoice_1, variant=self.variant
        ).first()
        self.assertIsNotNone(movement)
        self.assertEqual(movement.quantity_change, 20)
        self.assertEqual(movement.stock_before, 10)
        self.assertEqual(movement.stock_after, 30)
        self.assertEqual(movement.performed_by, self.warehouse_user)

    def test_warehouse_manager_rejects_invoice(self):
        self.client.force_authenticate(user=self.warehouse_user)
        res = self.client.post(
            f"/api/warehouse/invoices/{self.invoice_2.id}/reject/",
            {"notes": "Qadoq shikastlangan"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.invoice_2.refresh_from_db()
        self.other_variant.refresh_from_db()

        self.assertEqual(self.invoice_2.status, StockInInvoice.Status.REJECTED)
        self.assertEqual(self.other_variant.in_stock, 5)
        self.assertFalse(
            StockMovement.objects.filter(invoice=self.invoice_2).exists()
        )
