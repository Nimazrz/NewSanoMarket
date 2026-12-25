import random
import uuid

from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from account.models import Address
from market.models import Product

from .models import Order, OrderItem, PaymentSession
from .serializers import OrderSerializer

VALID_STATUSES = {k for k, _ in Order.STATUS_CHOICES}


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return (
            Order.objects.filter(buyer=self.request.user)
            .select_related("address")
            .prefetch_related("items")
            .order_by("-created")
        )

    def create(self, request, *args, **kwargs):
        items_data = request.data.get("items") or []
        if not isinstance(items_data, list) or len(items_data) == 0:
            return Response(
                {"items": ["At least one order item is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        products = {}
        for item in items_data:
            if item.get("price") not in (None, 0):
                return Response(
                    {"error": "You should not enter price!"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            pid = item.get("product")
            product = Product.objects.filter(pk=pid).first()
            if not product:
                return Response(
                    {"error": f"Product with id {pid} does not exist!"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            products[pid] = product

        address = None
        raw_addr = request.data.get("address")
        if isinstance(raw_addr, dict):
            address = Address.objects.create(
                custom_user=request.user,
                province=str(raw_addr.get("province", "")),
                city=str(raw_addr.get("city", "")),
                postal_code=str(raw_addr.get("postal_code", "")),
                address=str(raw_addr.get("address", "")),
            )
        elif isinstance(raw_addr, int):
            address = Address.objects.filter(pk=raw_addr, custom_user=request.user).first()
            if not address:
                return Response({"error": "Address not found"}, status=status.HTTP_400_BAD_REQUEST)

        order = Order.objects.create(
            buyer=request.user,
            address=address,
            first_name=str(request.data.get("first_name", request.user.first_name)),
            last_name=str(request.data.get("last_name", request.user.last_name)),
            phone=str(request.data.get("phone", request.user.phone)),
            status="awaiting_payment",
            total_price=0,
        )
        for item in items_data:
            product = products[item["product"]]
            unit_price = (
                product.offer_price
                if product.offer and product.offer_price
                else product.price
            )
            qty = max(1, int(item.get("quantity", 1) or 1))
            OrderItem.objects.create(
                order=order, product=product, price=unit_price, quantity=qty
            )
        order.recompute_total()
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        order = self.get_object()
        if order.status != "awaiting_payment":
            return Response(
                {"error": "مبلغ سفارش پرداخت شده و قابل تغییر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if "status" in request.data:
            st = str(request.data["status"])
            if st not in VALID_STATUSES:
                return Response(
                    {"status": ["Invalid status choice."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            order.status = st
        if "first_name" in request.data:
            order.first_name = str(request.data["first_name"])
        if "last_name" in request.data:
            order.last_name = str(request.data["last_name"])
        if "phone" in request.data:
            order.phone = str(request.data["phone"])
        order.save()
        return Response(OrderSerializer(order).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)


class PaymentRequestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        order = Order.objects.filter(pk=request.data.get("order_id"), buyer=request.user).first()
        if not order:
            return Response({"error": "Order not found"}, status=status.HTTP_404_NOT_FOUND)
        if order.status != "awaiting_payment":
            return Response(
                {"error": "Order is not awaiting payment"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        authority = f"SIM-{uuid.uuid4()}"
        PaymentSession.objects.create(
            authority=authority,
            order=order,
            amount=order.total_price,
            user=request.user,
        )
        startpay_url = request.build_absolute_uri(
            f"/api/orders/payment/verify/?order_id={order.id}&Authority={authority}"
        )
        return Response(
            {
                "simulated": True,
                "authority": authority,
                "amount": order.total_price,
                "startpay_url": startpay_url,
            }
        )


class PaymentVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        order_id = request.query_params.get("order_id")
        authority = str(request.query_params.get("Authority", ""))
        order = Order.objects.filter(pk=order_id, buyer=request.user).first()
        if not order:
            return Response({"error": "Order not found"}, status=status.HTTP_404_NOT_FOUND)
        payment = PaymentSession.objects.filter(
            authority=authority, order=order, user=request.user
        ).first()
        if not payment:
            return Response(
                {"error": "Payment verification failed"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        order.status = "paid"
        order.save(update_fields=["status", "updated"])
        for item in order.items.select_related("product").all():
            p = item.product
            p.inventory = max(0, p.inventory - item.quantity)
            p.sold_count += item.quantity
            p.save(update_fields=["inventory", "sold_count", "updated_at"])
        payment.delete()
        return Response(
            {
                "message": "Payment successful",
                "RefID": random.randint(10000000, 99999999),
                "order_id": order.id,
                "status": order.status,
            }
        )
