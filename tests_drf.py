"""End-to-end DRF API + frontend integration tests for SanoMarket."""
from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APITestCase

from account.models import Address, CustomUser
from market.models import Product


class SanoMarketDRFTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_sanomarket", verbosity=0)

    def _login_jwt(self, phone, password):
        res = self.client.post("/api/token/", {"phone": phone, "password": password}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)
        self.assertIn("refresh", res.data)
        return res.data["access"]

    def test_frontend_and_api_directory_served(self):
        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)
        shop = self.client.get("/shop.html")
        self.assertEqual(shop.status_code, 200)
        panel = self.client.get("/sano-ctrl-panel/")
        self.assertEqual(panel.status_code, 200)
        directory = self.client.get("/api")
        self.assertEqual(directory.status_code, 200)
        self.assertIn("DRF", directory.json()["runtime"])

    def test_categories_and_products_filter_search_ordering(self):
        cats = self.client.get("/api/market/categories/")
        self.assertEqual(cats.status_code, 200)
        self.assertEqual(len(cats.data), 14)

        prods = self.client.get("/api/market/products/?search=iPhone&ordering=-sold_count")
        self.assertEqual(prods.status_code, 200)
        self.assertEqual(prods.data["count"], 2)
        self.assertEqual(prods.data["results"][0]["name"], "iPhone 11")

        first_id = prods.data["results"][0]["id"]
        rel = self.client.get(f"/api/market/related_products/{first_id}")
        self.assertEqual(rel.status_code, 200)
        self.assertTrue(len(rel.data) >= 1)

    def test_signup_otp_jwt_and_profile(self):
        signup = self.client.post(
            "/api/account/signup/",
            {
                "phone": "09129998877",
                "first_name": "Sara",
                "last_name": "Ahmadi",
                "email": "sara@example.com",
                "password": "StrongPassword123",
                "password2": "StrongPassword123",
                "is_seller": False,
            },
            format="json",
        )
        self.assertEqual(signup.status_code, 201)

        sms = self.client.post("/api/account/signin/", {"phone": "09129998877"}, format="json")
        self.assertEqual(sms.status_code, 200)
        ver = self.client.post(
            "/api/account/verify_code/",
            {"verify_token": sms.data["verify_token"], "code": sms.data["dev_code"]},
            format="json",
        )
        self.assertEqual(ver.status_code, 200)
        access = ver.data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me = self.client.get("/api/account/auth/user/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["phone"], "09129998877")

        profile = self.client.get("/api/account/profile/")
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.data["first_name"], "Sara")

    def test_cart_checkout_and_payment_verify_updates_inventory(self):
        product = Product.objects.get(name="iPhone 15")
        initial_inv = product.inventory
        buyer = CustomUser.objects.get(phone="09120000002")
        address = Address.objects.filter(custom_user=buyer).first()

        # Anonymous add to cart works cleanly without CSRF error
        add = self.client.post("/api/cart/cart/add/", {"product_id": product.id}, format="json")
        self.assertEqual(add.status_code, 200)
        self.assertEqual(add.data["quantity"], 1)

        cart = self.client.get("/api/cart/cart/")
        self.assertEqual(cart.status_code, 200)
        self.assertEqual(len(cart.data["items"]), 1)

        # Authenticate as buyer via JWT
        access = self._login_jwt("09120000002", "buyer1234")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        create = self.client.post(
            "/api/cart/cart/create-order/",
            {"address_id": address.id},
            format="json",
        )
        self.assertEqual(create.status_code, 201)
        order_id = create.data["order_id"]

        pay_req = self.client.post(
            "/api/orders/payment/request/",
            {"order_id": order_id},
            format="json",
        )
        self.assertEqual(pay_req.status_code, 200)
        auth = pay_req.data["authority"]

        verify = self.client.get(f"/api/orders/payment/verify/?order_id={order_id}&Authority={auth}")
        self.assertEqual(verify.status_code, 200)
        self.assertEqual(verify.data["status"], "paid")

        product.refresh_from_db()
        self.assertEqual(product.inventory, initial_inv - 1)

    def test_admin_panel_requires_staff(self):
        buyer_access = self._login_jwt("09120000002", "buyer1234")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {buyer_access}")
        forbidden = self.client.get("/api/admin/overview/")
        self.assertEqual(forbidden.status_code, 403)

        seller_access = self._login_jwt("09120000001", "seller1234")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {seller_access}")
        ok = self.client.get("/api/admin/overview/")
        self.assertEqual(ok.status_code, 200)
        self.assertGreaterEqual(ok.data["counts"]["products"], 6)
