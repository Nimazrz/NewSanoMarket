from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import OrderViewSet, PaymentRequestView, PaymentVerifyView

router = DefaultRouter()
router.register("orders", OrderViewSet, basename="order")

urlpatterns = [
    path("payment/request/", PaymentRequestView.as_view(), name="payment_request"),
    path("payment/verify/", PaymentVerifyView.as_view(), name="payment_verify"),
    path("", include(router.urls)),
]
