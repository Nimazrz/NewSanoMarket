from django.conf import settings
from django.db import models

from account.models import Address
from market.models import Product


class Order(models.Model):
    STATUS_CHOICES = [
        ("awaiting_payment", "در انتظار پرداخت"),
        ("paid", "پرداخت شده"),
        ("shipping", "در حال ارسال"),
        ("delivered", "تحویل داده شده"),
        ("cancelled", "لغو شده"),
        ("returned", "مرجوع شده"),
    ]

    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    address = models.ForeignKey(
        Address,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default="awaiting_payment")
    total_price = models.PositiveBigIntegerField(default=0)

    class Meta:
        ordering = ["-created"]

    def recompute_total(self) -> int:
        total = sum(item.price * item.quantity for item in self.items.all())
        self.total_price = total
        self.save(update_fields=["total_price", "updated"])
        return total


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="order_items")
    price = models.PositiveBigIntegerField()
    quantity = models.PositiveIntegerField(default=1)

    @property
    def get_cost(self) -> int:
        return self.price * self.quantity


class PaymentSession(models.Model):
    authority = models.CharField(max_length=100, primary_key=True)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="payment_sessions")
    amount = models.PositiveBigIntegerField()
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
