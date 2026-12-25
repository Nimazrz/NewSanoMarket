from django.urls import path

from .views import (
    CartAddView,
    CartClearView,
    CartCreateOrderView,
    CartDecreaseView,
    CartDetailView,
    CartRemoveItemView,
)

urlpatterns = [
    path("cart/", CartDetailView.as_view(), name="cart_detail"),
    path("cart/add/", CartAddView.as_view(), name="cart_add"),
    path("cart/decrease/", CartDecreaseView.as_view(), name="cart_decrease"),
    path("cart/remove-item/", CartRemoveItemView.as_view(), name="cart_remove_item"),
    path("cart/clear/", CartClearView.as_view(), name="cart_clear"),
    path("cart/create-order/", CartCreateOrderView.as_view(), name="cart_create_order"),
]
