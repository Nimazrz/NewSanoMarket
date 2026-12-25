from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from account.models import Address
from market.models import Product
from orders.models import Order, OrderItem


def _get_cart(request):
    cart = request.session.get("cart")
    if not isinstance(cart, dict):
        cart = {}
        request.session["cart"] = cart
    return cart


def _cart_total(cart):
    return sum(int(entry.get("price", 0) or 0) * int(entry.get("quantity", 0)) for entry in cart.values())


class CartDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        cart = _get_cart(request)
        items = []
        for pid_str, entry in cart.items():
            product = Product.objects.filter(pk=int(pid_str)).prefetch_related("images").first()
            if product:
                first_img = product.images.first()
                image_url = first_img.image_file if first_img and first_img.image_file else "/images/no-image.jpg"
                current_price = (
                    product.offer_price
                    if product.offer_price and product.offer_price > 0
                    else product.price
                )
                prod_data = {
                    "id": product.id,
                    "name": product.name,
                    "price": current_price,
                    "image_url": image_url,
                }
            else:
                prod_data = None
            qty = int(entry.get("quantity", 0))
            price = int(entry.get("price", 0) or 0)
            items.append(
                {
                    "quantity": qty,
                    "price": price,
                    "total": price * qty,
                    "product": prod_data,
                }
            )
        return Response({"items": items, "total_price": _cart_total(cart)})


class CartAddView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            product_id = int(request.data.get("product_id"))
        except (TypeError, ValueError):
            return Response(
                {"product_id": ["A valid integer is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        product = Product.objects.filter(pk=product_id).first()
        if not product:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        cart = _get_cart(request)
        key = str(product.id)
        current_qty = int(cart.get(key, {}).get("quantity", 0))
        if current_qty >= product.inventory:
            return Response(
                {"message": "به سقف موجودی محصول رسیده‌اید"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        unit_price = (
            product.offer_price
            if product.offer_price and product.offer_price > 0
            else product.price
        )
        cart[key] = {"quantity": current_qty + 1, "price": int(unit_price)}
        request.session.modified = True
        return Response(cart[key])


class CartDecreaseView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            product_id = int(request.data.get("product_id"))
        except (TypeError, ValueError):
            return Response(
                {"product_id": ["A valid integer is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        product = Product.objects.filter(pk=product_id).first()
        if not product:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        cart = _get_cart(request)
        key = str(product.id)
        if key not in cart:
            return Response(
                {"error": f"Product {key} not in cart"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if cart[key]["quantity"] > 1:
            cart[key]["quantity"] -= 1
            request.session.modified = True
            return Response(cart[key])
        del cart[key]
        request.session.modified = True
        return Response(None)


class CartRemoveItemView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            product_id = int(request.data.get("product_id"))
        except (TypeError, ValueError):
            return Response(
                {"product_id": ["A valid integer is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        cart = _get_cart(request)
        key = str(product_id)
        if key not in cart:
            return Response({"error": "Product not in cart"}, status=status.HTTP_400_BAD_REQUEST)
        del cart[key]
        request.session.modified = True
        return Response({"message": "Product removed"})


class CartClearView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        request.session["cart"] = {}
        request.session.modified = True
        return Response({"message": "سبد خرید با موفقیت خالی شد"})


class CartCreateOrderView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response(
                {"error": "User is not authenticated"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        cart = _get_cart(request)
        if not cart:
            return Response({"error": "Cart is empty"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            address_id = int(request.data.get("address_id"))
        except (TypeError, ValueError):
            return Response({"error": "Address not found"}, status=status.HTTP_400_BAD_REQUEST)
        address = Address.objects.filter(pk=address_id, custom_user=request.user).first()
        if not address:
            return Response({"error": "Address not found"}, status=status.HTTP_400_BAD_REQUEST)
        products_map = {}
        for pid_str in cart.keys():
            p = Product.objects.filter(pk=int(pid_str)).first()
            if not p:
                return Response(
                    {"error": f"Product with id {pid_str} not found"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            products_map[pid_str] = p

        order = Order.objects.create(
            buyer=request.user,
            address=address,
            first_name=str(request.data.get("first_name", request.user.first_name)),
            last_name=str(request.data.get("last_name", request.user.last_name)),
            phone=str(request.data.get("phone", request.user.phone)),
            status="awaiting_payment",
            total_price=_cart_total(cart),
        )
        for pid_str, entry in cart.items():
            OrderItem.objects.create(
                order=order,
                product=products_map[pid_str],
                price=int(entry["price"]),
                quantity=int(entry["quantity"]),
            )
        order.recompute_total()
        request.session["cart"] = {}
        request.session.modified = True
        return Response(
            {"message": "Order created successfully", "order_id": order.id},
            status=status.HTTP_201_CREATED,
        )
