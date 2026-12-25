from django.core.management.base import BaseCommand

from account.models import Address, CustomUser
from market.models import Comment, Product, ProductImage, ProductInfo, ProductRating

SEED_PRODUCTS = [
    {
        "name": "Samsung Galaxy S25 Ultra",
        "category": "electronics",
        "price": 89000000,
        "offer": 10,
        "inventory": 15,
        "sold_count": 42,
        "description": "Flagship smartphone with titanium frame, AMOLED display, and pro-grade camera.",
        "info": [
            {"title": "Display", "text": "6.9-inch Dynamic AMOLED 2X"},
            {"title": "Storage", "text": "256 GB"},
        ],
        "images": [
            {"file": "/media/None/s251.jpeg", "title": "Galaxy S25 Front"},
            {"file": "/media/None/s252.jpeg", "title": "Galaxy S25 Back"},
        ],
        "rating": 5,
        "comment": {"title": "Excellent display", "text": "Very smooth screen and fast battery charging."},
    },
    {
        "name": "iPhone 15",
        "category": "electronics",
        "price": 58000000,
        "offer": 5,
        "inventory": 20,
        "sold_count": 68,
        "description": "Apple iPhone 15 with Dynamic Island, 48MP main camera, and USB-C.",
        "info": [
            {"title": "Chip", "text": "A16 Bionic"},
            {"title": "Storage", "text": "128 GB"},
        ],
        "images": [
            {"file": "/media/None/151.jpeg", "title": "iPhone 15 Front"},
            {"file": "/media/None/152.jpeg", "title": "iPhone 15 Back"},
        ],
        "rating": 4,
        "comment": {"title": "Great upgrade", "text": "Camera quality in low light is impressive."},
    },
    {
        "name": "iPhone 11",
        "category": "electronics",
        "price": 29500000,
        "offer": 15,
        "inventory": 12,
        "sold_count": 95,
        "description": "Reliable dual-camera smartphone with Liquid Retina display and all-day battery.",
        "info": [
            {"title": "Display", "text": "6.1-inch Liquid Retina HD"},
            {"title": "Storage", "text": "64 GB"},
        ],
        "images": [
            {"file": "/media/None/111.jpeg", "title": "iPhone 11 Front"},
            {"file": "/media/None/112.jpeg", "title": "iPhone 11 Back"},
        ],
        "rating": 4,
    },
    {
        "name": "Samsung Galaxy A51",
        "category": "electronics",
        "price": 14500000,
        "offer": None,
        "inventory": 18,
        "sold_count": 54,
        "description": "Mid-range smartphone featuring quad camera setup and Super AMOLED screen.",
        "info": [
            {"title": "Battery", "text": "4000 mAh"},
            {"title": "RAM", "text": "6 GB"},
        ],
        "images": [
            {"file": "/media/None/a511.jpeg", "title": "Galaxy A51 Front"},
            {"file": "/media/None/a512.jpeg", "title": "Galaxy A51 Back"},
        ],
        "rating": 4,
    },
    {
        "name": "Ultrabook Laptop Pro 14",
        "category": "electronics",
        "price": 62000000,
        "offer": 12,
        "inventory": 8,
        "sold_count": 23,
        "description": "Lightweight aluminum laptop built for everyday productivity and multitasking.",
        "info": [
            {"title": "RAM", "text": "16 GB"},
            {"title": "SSD", "text": "512 GB NVMe"},
        ],
        "images": [
            {"file": "/media/None/l1.jpeg", "title": "Laptop Pro View 1"},
            {"file": "/media/None/l2.jpeg", "title": "Laptop Pro View 2"},
        ],
        "rating": 5,
    },
    {
        "name": "Studio Laptop Air 15",
        "category": "electronics",
        "price": 48500000,
        "offer": 8,
        "inventory": 10,
        "sold_count": 31,
        "description": "Slim 15-inch notebook with vivid IPS panel and quiet thermal design.",
        "info": [
            {"title": "Display", "text": "15.6-inch FHD IPS"},
            {"title": "Weight", "text": "1.5 kg"},
        ],
        "images": [
            {"file": "/media/None/l11.jpeg", "title": "Laptop Air View 1"},
            {"file": "/media/None/l12.jpeg", "title": "Laptop Air View 2"},
        ],
        "rating": 4,
    },
]


class Command(BaseCommand):
    help = "Seed SanoMarket demo users, address, products, images, ratings, and comments (idempotent)."

    def handle(self, *args, **options):
        seller, created_seller = CustomUser.objects.get_or_create(
            phone="09120000001",
            defaults={
                "first_name": "Sano",
                "last_name": "Seller",
                "email": "seller@sanomarket.local",
                "is_seller": True,
                "national_code": "0012345678",
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )
        if created_seller:
            seller.set_password("seller1234")
            seller.save()

        buyer, created_buyer = CustomUser.objects.get_or_create(
            phone="09120000002",
            defaults={
                "first_name": "Ali",
                "last_name": "Rezaei",
                "email": "buyer@sanomarket.local",
                "is_seller": False,
                "is_staff": False,
                "is_active": True,
            },
        )
        if created_buyer:
            buyer.set_password("buyer1234")
            buyer.save()

        Address.objects.get_or_create(
            custom_user=buyer,
            postal_code="1234567890",
            defaults={
                "province": "Tehran",
                "city": "Tehran",
                "address": "Valiasr St, No. 42, Unit 5",
            },
        )

        created_count = 0
        for item in SEED_PRODUCTS:
            product, created = Product.objects.get_or_create(
                name=item["name"],
                owner=seller,
                defaults={
                    "category": item["category"],
                    "price": item["price"],
                    "offer": item["offer"],
                    "inventory": item["inventory"],
                    "sold_count": item["sold_count"],
                    "description": item["description"],
                },
            )
            if not created:
                continue
            created_count += 1
            for info in item["info"]:
                ProductInfo.objects.create(
                    product=product, title=info["title"], text=info["text"]
                )
            for img in item["images"]:
                ProductImage.objects.create(
                    product=product, image_file=img["file"], title=img["title"]
                )
            ProductRating.objects.get_or_create(
                product=product, user=buyer, defaults={"stars": item["rating"]}
            )
            if "comment" in item:
                Comment.objects.create(
                    user=buyer,
                    product=product,
                    title=item["comment"]["title"],
                    text=item["comment"]["text"],
                )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed complete. Users={CustomUser.objects.count()}, "
                f"Products={Product.objects.count()} (+{created_count} new)."
            )
        )
