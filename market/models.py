from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Product(models.Model):
    CATEGORY_CHOICES = [
        ("electronics", "کالای دیجیتال"),
        ("clothing", "پوشاک"),
        ("books", "کتاب و لوازم تحریر"),
        ("home_appliances", "لوازم خانگی"),
        ("beauty", "آرایشی و بهداشتی"),
        ("toys", "اسباب‌بازی و کودک"),
        ("sports", "ورزشی و سفر"),
        ("food", "خواروبار"),
        ("automotive", "خودرو و موتور"),
        ("jewelry", "زیورآلات و اکسسوری"),
        ("furniture", "مبلمان و دکوراسیون"),
        ("medical", "تجهیزات پزشکی"),
        ("music", "موسیقی و آلات موسیقی"),
        ("others", "چیز های دیگر"),
    ]

    name = models.CharField(max_length=255)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="products",
    )
    category = models.CharField(
        max_length=50,
        choices=CATEGORY_CHOICES,
        default="electronics",
    )
    price = models.PositiveBigIntegerField()
    offer = models.PositiveIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    offer_price = models.PositiveBigIntegerField(null=True, blank=True)
    inventory = models.PositiveIntegerField(default=0)
    description = models.TextField(null=True, blank=True)
    sold_count = models.PositiveIntegerField(default=0)
    offer_start = models.DateTimeField(null=True, blank=True)
    offer_end = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        unique_together = ("name", "owner")

    def __str__(self):
        return self.name


class ProductInfo(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="info",
    )
    title = models.CharField(max_length=255, null=True, blank=True)
    text = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class ProductImage(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image_file = models.CharField(max_length=500, blank=True, default="")
    title = models.CharField(max_length=255, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class ProductRating(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="ratings",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="ratings",
    )
    stars = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("product", "user")


class Comment(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    title = models.CharField(max_length=255)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
