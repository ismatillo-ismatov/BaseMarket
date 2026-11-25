from decimal import Decimal
from unittest.mock import MagicMock, patch

from celery.exceptions import Retry
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import override_settings
import requests
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import StoreProfile
from catalog.models import Category, Product, ProductVariant
from finance.models import BalanceTransaction, SellerBalance
from services.models import LiderWebhookOrder
from services.tasks import sync_variant_to_lider_task
from warehouse.models import InboundInvoice, InboundInvoiceItem, StockMovement

User = get_user_model()


@override_settings(
    LIDER_CRM_API_URL="http://lider-crm:8000/api/webhooks/basemarket/stock/",
    LIDER_CRM_API_KEY="test-lider-secret-key-2026",
)
class LiderCRMBidirectionalIntegrationTests(APITestCase):
    def setUp(self):
        self.seller_user = User.objects.create_user(
            username="lider_seller",
            email="lider_seller@test.uz",
            password="Password123!",
            role=User.Role.SELLER,
        )
        self.store = StoreProfile.objects.create(
            user=self.seller_user,
            store_name="Lider Sync Store",
        )
        self.warehouse_user = User.objects.create_user(
            username="lider_omborchi",
            email="lider_omborchi@test.uz",
            password="Password123!",
            role=User.Role.WAREHOUSE_MANAGER,
            is_staff=True,
        )
        self.category = Category.objects.create(
            name="Elektronika",
            default_commission_rate=Decimal("10.00"),
        )
        self.product = Product.objects.create(
            seller=self.store,
            category=self.category,
            title="Mahsulot nomi",
            mxik_code="08517120001000000",
            base_seller_price=Decimal("250000.00"),
            affiliate_fee=Decimal("30000.00"),
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            sku_code="BM-SKU-001",
            in_stock=30,
        )
        self.webhook_url = "/api/sync/webhook/"
        self.valid_headers = {"HTTP_X_WEBHOOK_SECRET": "test-lider-secret-key-2026"}

    def test_allowed_hosts_contains_base_market(self):
        self.assertIn("base-market", settings.ALLOWED_HOSTS)

    @patch("services.lider_sync.requests.post")
    def test_outbound_sync_on_inbound_invoice_acceptance_and_price_update(self, mock_post):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = b'{"status": "ok"}'
        mock_response.json.return_value = {"status": "ok"}
        mock_post.return_value = mock_response

        invoice = InboundInvoice.objects.create(
            seller=self.store,
            status=InboundInvoice.Status.SUBMITTED,
        )
        item = InboundInvoiceItem.objects.create(
            invoice=invoice,
            variant=self.variant,
            declared_quantity=20,
        )

        self.client.force_authenticate(user=self.warehouse_user)
        with patch("services.tasks.sync_variant_to_lider_task.delay") as mock_delay:
            mock_delay.side_effect = lambda vid: sync_variant_to_lider_task.run(vid)
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(
                    f"/api/warehouse/invoices/{invoice.id}/accept/",
                    {"items": [{"id": item.id, "accepted_quantity": 20}]},
                    format="json",
                )
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            mock_delay.assert_called_once_with(self.variant.id)

        self.variant.refresh_from_db()
        self.product.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 50)
        self.assertEqual(self.product.sync_status, Product.SyncStatus.SYNCED)

        mock_post.assert_called_once_with(
            "http://lider-crm:8000/api/webhooks/basemarket/stock/",
            json={
                "external_product_id": self.product.id,
                "product_name": "Mahsulot nomi",
                "sku": "BM-SKU-001",
                "price": 280000,
                "affiliate_fee": 30000,
                "in_stock": 50,
            },
            headers={
                "X-Webhook-Secret": "test-lider-secret-key-2026",
                "Content-Type": "application/json",
            },
            timeout=5,
        )

        # Now update product price and affiliate_fee via PATCH
        mock_post.reset_mock()
        self.client.force_authenticate(user=self.seller_user)
        with patch("services.tasks.sync_variant_to_lider_task.delay") as mock_delay:
            mock_delay.side_effect = lambda vid: sync_variant_to_lider_task.run(vid)
            with self.captureOnCommitCallbacks(execute=True):
                patch_res = self.client.patch(
                    f"/api/catalog/products/{self.product.id}/",
                    {
                        "base_seller_price": "300000.00",
                        "affiliate_fee": "45000.00",
                    },
                    format="json",
                )
            self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
            mock_delay.assert_called_once_with(self.variant.id)

        mock_post.assert_called_once_with(
            "http://lider-crm:8000/api/webhooks/basemarket/stock/",
            json={
                "external_product_id": self.product.id,
                "product_name": "Mahsulot nomi",
                "sku": "BM-SKU-001",
                "price": 345000,
                "affiliate_fee": 45000,
                "in_stock": 50,
            },
            headers={
                "X-Webhook-Secret": "test-lider-secret-key-2026",
                "Content-Type": "application/json",
            },
            timeout=5,
        )

    @patch("services.lider_sync.requests.post")
    def test_outbound_sync_timeout_retries_without_breaking_invoice_save(self, mock_post):
        mock_post.side_effect = requests.Timeout("Lider CRM timeout after 5s")

        invoice = InboundInvoice.objects.create(
            seller=self.store,
            status=InboundInvoice.Status.SUBMITTED,
        )
        item = InboundInvoiceItem.objects.create(
            invoice=invoice,
            variant=self.variant,
            declared_quantity=10,
        )

        self.client.force_authenticate(user=self.warehouse_user)
        with patch("services.tasks.sync_variant_to_lider_task.delay") as mock_delay:
            mock_delay.side_effect = lambda vid: sync_variant_to_lider_task.run(vid)
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(
                    f"/api/warehouse/invoices/{invoice.id}/accept/",
                    {"items": [{"id": item.id, "accepted_quantity": 10}]},
                    format="json",
                )
            # Main invoice acceptance must not fail even when Lider CRM times out
            self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 40)

        # Verify task explicitly calls self.retry when executed
        with patch.object(sync_variant_to_lider_task, "retry", side_effect=Retry("Retrying")) as mock_retry:
            with self.assertRaises(Retry):
                sync_variant_to_lider_task.run(self.variant.id)
            mock_retry.assert_called_once()

    def test_inbound_webhook_rejects_missing_or_invalid_secret_with_403(self):
        payload = {
            "order_id": "LIDER-403",
            "sku": "BM-SKU-001",
            "quantity": 1,
            "status": "CONFIRMED",
        }
        # Missing header
        res_missing = self.client.post(self.webhook_url, payload, format="json")
        self.assertEqual(res_missing.status_code, status.HTTP_403_FORBIDDEN)

        # Wrong header
        res_wrong = self.client.post(
            self.webhook_url,
            payload,
            format="json",
            HTTP_X_WEBHOOK_SECRET="wrong-secret-key",
        )
        self.assertEqual(res_wrong.status_code, status.HTTP_403_FORBIDDEN)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 30)
        self.assertEqual(self.variant.reserved, 0)

    def test_inbound_webhook_flow_confirmed_to_in_transit_to_delivered(self):
        # Product net_seller_payout = 250,000 - 10% (25,000) = 225,000 UZS per unit
        expected_payout = Decimal("450000.00")  # 2 units * 225,000

        # 1. CONFIRMED
        res_confirmed = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1024",
                "sku": "BM-SKU-001",
                "quantity": 2,
                "status": "CONFIRMED",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_confirmed.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 28)
        self.assertEqual(self.variant.reserved, 2)
        self.assertEqual(self.variant.in_transit, 0)
        self.assertTrue(
            StockMovement.objects.filter(
                variant=self.variant,
                reference_id="LIDER-1024",
                movement_type=StockMovement.MovementType.ORDER_RESERVED,
                quantity_change=-2,
            ).exists()
        )

        # 2. IN_TRANSIT
        res_transit = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1024",
                "sku": "BM-SKU-001",
                "quantity": 2,
                "status": "IN_TRANSIT",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_transit.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 28)
        self.assertEqual(self.variant.reserved, 0)
        self.assertEqual(self.variant.in_transit, 2)

        balance = SellerBalance.objects.get(seller=self.store)
        self.assertEqual(balance.hold_balance, expected_payout)
        self.assertEqual(balance.available_balance, Decimal("0.00"))
        self.assertTrue(
            BalanceTransaction.objects.filter(
                balance=balance,
                reference_order_id="LIDER-1024",
                transaction_type=BalanceTransaction.TransactionType.ORDER_TRANSIT_HOLD,
                amount=expected_payout,
            ).exists()
        )

        # 3. DELIVERED
        res_delivered = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1024",
                "sku": "BM-SKU-001",
                "quantity": 2,
                "status": "DELIVERED",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_delivered.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        balance.refresh_from_db()

        self.assertEqual(self.variant.in_stock, 28)
        self.assertEqual(self.variant.reserved, 0)
        self.assertEqual(self.variant.in_transit, 0)
        self.assertEqual(balance.hold_balance, Decimal("0.00"))
        self.assertEqual(balance.available_balance, expected_payout)
        self.assertEqual(balance.total_earned, expected_payout)
        self.assertTrue(
            BalanceTransaction.objects.filter(
                balance=balance,
                reference_order_id="LIDER-1024",
                transaction_type=BalanceTransaction.TransactionType.ORDER_DELIVERED_RELEASE,
                amount=expected_payout,
            ).exists()
        )

    def test_inbound_webhook_flow_confirmed_to_cancelled(self):
        # 1. CONFIRMED (3 units)
        res_confirmed = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1025",
                "sku": "BM-SKU-001",
                "quantity": 3,
                "status": "CONFIRMED",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_confirmed.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 27)
        self.assertEqual(self.variant.reserved, 3)

        # 2. CANCELLED
        res_cancelled = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1025",
                "sku": "BM-SKU-001",
                "quantity": 3,
                "status": "CANCELLED",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_cancelled.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 30)
        self.assertEqual(self.variant.reserved, 0)
        self.assertEqual(self.variant.in_transit, 0)

        balance = SellerBalance.objects.get(seller=self.store)
        self.assertEqual(balance.hold_balance, Decimal("0.00"))
        self.assertEqual(balance.available_balance, Decimal("0.00"))

    def test_inbound_webhook_flow_in_transit_to_returned(self):
        expected_hold = Decimal("225000.00")  # 1 unit * 225,000

        # 1. CONFIRMED -> 2. IN_TRANSIT
        self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1026",
                "sku": "BM-SKU-001",
                "quantity": 1,
                "status": "CONFIRMED",
            },
            format="json",
            **self.valid_headers,
        )
        self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1026",
                "sku": "BM-SKU-001",
                "quantity": 1,
                "status": "IN_TRANSIT",
            },
            format="json",
            **self.valid_headers,
        )
        self.variant.refresh_from_db()
        balance = SellerBalance.objects.get(seller=self.store)
        self.assertEqual(self.variant.in_stock, 29)
        self.assertEqual(self.variant.in_transit, 1)
        self.assertEqual(balance.hold_balance, expected_hold)

        # 3. RETURNED
        res_returned = self.client.post(
            self.webhook_url,
            {
                "order_id": "LIDER-1026",
                "sku": "BM-SKU-001",
                "quantity": 1,
                "status": "RETURNED",
            },
            format="json",
            **self.valid_headers,
        )
        self.assertEqual(res_returned.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        balance.refresh_from_db()

        self.assertEqual(self.variant.in_stock, 30)
        self.assertEqual(self.variant.reserved, 0)
        self.assertEqual(self.variant.in_transit, 0)
        self.assertEqual(balance.hold_balance, Decimal("0.00"))
        self.assertEqual(balance.available_balance, Decimal("0.00"))
        self.assertTrue(
            BalanceTransaction.objects.filter(
                balance=balance,
                reference_order_id="LIDER-1026",
                transaction_type=BalanceTransaction.TransactionType.ORDER_CANCELLED_REVERT,
                amount=-expected_hold,
            ).exists()
        )

    def test_inbound_webhook_idempotency_prevents_duplicate_processing(self):
        payload_confirmed = {
            "order_id": "LIDER-1027",
            "sku": "BM-SKU-001",
            "quantity": 2,
            "status": "CONFIRMED",
        }
        res1 = self.client.post(
            self.webhook_url, payload_confirmed, format="json", **self.valid_headers
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data["detail"], "Processed")

        # Duplicate CONFIRMED
        res2 = self.client.post(
            self.webhook_url, payload_confirmed, format="json", **self.valid_headers
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data["detail"], "Already processed")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 28)
        self.assertEqual(self.variant.reserved, 2)

        # Move to IN_TRANSIT and DELIVERED
        self.client.post(
            self.webhook_url,
            {**payload_confirmed, "status": "IN_TRANSIT"},
            format="json",
            **self.valid_headers,
        )
        self.client.post(
            self.webhook_url,
            {**payload_confirmed, "status": "DELIVERED"},
            format="json",
            **self.valid_headers,
        )

        balance = SellerBalance.objects.get(seller=self.store)
        self.assertEqual(balance.available_balance, Decimal("450000.00"))

        # Duplicate DELIVERED and stale IN_TRANSIT / CANCELLED after DELIVERED
        for stale_status in ("DELIVERED", "IN_TRANSIT", "CONFIRMED", "CANCELLED"):
            dup_res = self.client.post(
                self.webhook_url,
                {**payload_confirmed, "status": stale_status},
                format="json",
                **self.valid_headers,
            )
            self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
            self.assertEqual(dup_res.data["detail"], "Already processed")

        self.variant.refresh_from_db()
        balance.refresh_from_db()
        self.assertEqual(self.variant.in_stock, 28)
        self.assertEqual(self.variant.reserved, 0)
        self.assertEqual(self.variant.in_transit, 0)
        self.assertEqual(balance.hold_balance, Decimal("0.00"))
        self.assertEqual(balance.available_balance, Decimal("450000.00"))
        self.assertEqual(LiderWebhookOrder.objects.filter(order_id="LIDER-1027").count(), 1)
