from django.db.models.signals import pre_save
from django.dispatch import receiver

from .models import Product


def compute_offer_price(price: int, offer):
    if price is None or int(price) <= 0:
        raise ValueError("Price must be a positive integer.")
    price = int(price)
    if offer in (None, "", 0, "0"):
        return None, None
    offer_int = int(offer)
    if offer_int < 0 or offer_int > 100:
        raise ValueError("Offer percentage must be between 0 and 100.")
    if offer_int == 0:
        return None, None
    discount = (offer_int / 100.0) * price
    return offer_int, int(price - discount)


@receiver(pre_save, sender=Product)
def update_offer_price(sender, instance: Product, **kwargs):
    offer, offer_price = compute_offer_price(instance.price, instance.offer)
    instance.offer = offer
    instance.offer_price = offer_price
