from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from account.models import Address, CustomUser
from account.serializers import AddressSerializer
from market.models import Comment, Product, ProductRating
from market.serializers import ProductSerializer
from market.signals import compute_offer_price
from orders.models import Order, PaymentSession
from orders.serializers import OrderSerializer


class IsStaffUser(permissions.BasePermission):
    message = "Admin (staff) access required."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


def _user_dict(u: CustomUser):
    return {
        "id": u.id,
        "phone": u.phone,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "email": u.email,
        "is_seller": u.is_seller,
        "is_staff": u.is_staff,
        "is_active": u.is_active,
        "national_code": u.national_code,
        "created_at": u.created_at.isoformat(),
    }


class AdminOverviewView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        paid_qs = Order.objects.filter(status__in=["paid", "delivered", "shipping"])
        revenue = sum(o.total_price for o in paid_qs)
        return Response(
            {
                "counts": {
                    "users": CustomUser.objects.count(),
                    "products": Product.objects.count(),
                    "orders": Order.objects.count(),
                    "comments": Comment.objects.count(),
                    "ratings": ProductRating.objects.count(),
                    "addresses": Address.objects.count(),
                    "active_payments": PaymentSession.objects.count(),
                },
                "metrics": {
                    "paid_revenue": revenue,
                    "paid_orders": paid_qs.count(),
                    "low_stock_products": Product.objects.filter(inventory__lte=5).count(),
                },
                "categories": [{"key": k, "label": label} for k, label in Product.CATEGORY_CHOICES],
                "order_statuses": [{"key": k, "label": label} for k, label in Order.STATUS_CHOICES],
            }
        )


class AdminUsersView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        return Response([_user_dict(u) for u in CustomUser.objects.order_by("id")])

    def post(self, request):
        phone = str(request.data.get("phone", "")).strip()
        first_name = str(request.data.get("first_name", "")).strip()
        last_name = str(request.data.get("last_name", "")).strip()
        password = str(request.data.get("password", ""))
        if not phone or not phone.isdigit() or len(phone) > 11:
            return Response(
                {"error": "Valid numeric phone (max 11 digits) is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not first_name or not last_name or not password:
            return Response(
                {"error": "first_name, last_name, and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if CustomUser.objects.filter(phone=phone).exists():
            return Response(
                {"error": "A user with this phone already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        is_seller = bool(request.data.get("is_seller"))
        user = CustomUser.objects.create_user(
            phone=phone,
            password=password,
            first_name=first_name,
            last_name=last_name,
            email=str(request.data.get("email")).strip() if request.data.get("email") else None,
            is_seller=is_seller,
            is_staff=bool(request.data.get("is_staff")),
            national_code=(
                str(request.data.get("national_code")).strip()
                if is_seller and request.data.get("national_code")
                else None
            ),
        )
        return Response(_user_dict(user), status=status.HTTP_201_CREATED)


class AdminUserDetailView(APIView):
    permission_classes = [IsStaffUser]

    def patch(self, request, pk: int):
        user = CustomUser.objects.filter(pk=pk).first()
        if not user:
            return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        if "first_name" in request.data:
            user.first_name = str(request.data["first_name"]).strip()
        if "last_name" in request.data:
            user.last_name = str(request.data["last_name"]).strip()
        if "is_seller" in request.data:
            user.is_seller = bool(request.data["is_seller"])
        if "is_staff" in request.data:
            if user.id == request.user.id and not request.data["is_staff"]:
                return Response(
                    {"error": "Cannot remove staff access from your own account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.is_staff = bool(request.data["is_staff"])
        if "is_active" in request.data:
            if user.id == request.user.id and not request.data["is_active"]:
                return Response(
                    {"error": "Cannot deactivate your own account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.is_active = bool(request.data["is_active"])
        user.save()
        return Response(_user_dict(user))

    def delete(self, request, pk: int):
        if pk == request.user.id:
            return Response(
                {"error": "Cannot delete your own active admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        deleted, _ = CustomUser.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminProductsView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, request):
        qs = Product.objects.all().prefetch_related("info", "images", "comments", "ratings").order_by("id")
        return Response(ProductSerializer(qs, many=True, context={"request": request}).data)

    def post(self, request):
        name = str(request.data.get("name", "")).strip()
        if not name:
            return Response({"error": "Product name is required."}, status=status.HTTP_400_BAD_REQUEST)
        category = str(request.data.get("category", "electronics"))
        if category not in {k for k, _ in Product.CATEGORY_CHOICES}:
            return Response({"error": "Invalid category."}, status=status.HTTP_400_BAD_REQUEST)
        owner_id = request.data.get("owner") or request.user.id
        owner = CustomUser.objects.filter(pk=owner_id).first()
        if not owner:
            return Response({"error": "Owner user not found."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            price = int(request.data.get("price"))
            offer, offer_price = compute_offer_price(price, request.data.get("offer"))
        except (TypeError, ValueError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        inv = max(0, int(request.data.get("inventory", 0) or 0))
        product = Product.objects.create(
            name=name,
            owner=owner,
            category=category,
            price=price,
            offer=offer,
            offer_price=offer_price,
            inventory=inv,
            description=str(request.data.get("description")) if request.data.get("description") else None,
        )
        return Response(
            ProductSerializer(product, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class AdminProductDetailView(APIView):
    permission_classes = [IsStaffUser]

    def patch(self, request, pk: int):
        product = Product.objects.filter(pk=pk).first()
        if not product:
            return Response({"error": "Product not found."}, status=status.HTTP_404_NOT_FOUND)
        if "name" in request.data:
            product.name = str(request.data["name"]).strip()
        if "category" in request.data:
            if request.data["category"] not in {k for k, _ in Product.CATEGORY_CHOICES}:
                return Response({"error": "Invalid category."}, status=status.HTTP_400_BAD_REQUEST)
            product.category = request.data["category"]
        if "description" in request.data:
            d = request.data["description"]
            product.description = None if d is None else str(d)
        if "inventory" in request.data:
            inv = int(request.data["inventory"])
            if inv < 0:
                return Response(
                    {"error": "Inventory must be a non-negative number."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            product.inventory = inv
        try:
            next_price = int(request.data["price"]) if "price" in request.data else product.price
            next_offer = request.data["offer"] if "offer" in request.data else product.offer
            offer, offer_price = compute_offer_price(next_price, next_offer)
            product.price = next_price
            product.offer = offer
            product.offer_price = offer_price
        except (TypeError, ValueError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        product.save()
        return Response(ProductSerializer(product, context={"request": request}).data)

    def delete(self, _request, pk: int):
        deleted, _ = Product.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "Product not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminOrdersView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        qs = Order.objects.select_related("address").prefetch_related("items").order_by("-created")
        return Response(OrderSerializer(qs, many=True).data)


class AdminOrderDetailView(APIView):
    permission_classes = [IsStaffUser]

    def patch(self, request, pk: int):
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        if "status" in request.data:
            st = str(request.data["status"])
            if st not in {k for k, _ in Order.STATUS_CHOICES}:
                return Response({"error": "Invalid order status."}, status=status.HTTP_400_BAD_REQUEST)
            order.status = st
        order.save()
        return Response(OrderSerializer(order).data)

    def delete(self, _request, pk: int):
        deleted, _ = Order.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminCommentsView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        qs = Comment.objects.select_related("product", "user").order_by("-created_at")
        return Response(
            [
                {
                    "id": c.id,
                    "user": c.user_id,
                    "product": c.product_id,
                    "title": c.title,
                    "text": c.text,
                    "created_at": c.created_at.isoformat(),
                    "product_name": c.product.name,
                    "user_phone": c.user.phone,
                }
                for c in qs
            ]
        )


class AdminCommentDetailView(APIView):
    permission_classes = [IsStaffUser]

    def delete(self, _request, pk: int):
        deleted, _ = Comment.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "Comment not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminRatingsView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        qs = ProductRating.objects.select_related("product", "user").order_by("-created_at")
        return Response(
            [
                {
                    "id": r.id,
                    "user": r.user_id,
                    "product": r.product_id,
                    "stars": r.stars,
                    "created_at": r.created_at.isoformat(),
                    "product_name": r.product.name,
                    "user_phone": r.user.phone,
                }
                for r in qs
            ]
        )


class AdminRatingDetailView(APIView):
    permission_classes = [IsStaffUser]

    def delete(self, _request, pk: int):
        deleted, _ = ProductRating.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "Rating not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminAddressesView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, _request):
        qs = Address.objects.select_related("custom_user").order_by("-created_at")
        return Response(
            [
                {**AddressSerializer(a).data, "user_phone": a.custom_user.phone}
                for a in qs
            ]
        )


class AdminAddressDetailView(APIView):
    permission_classes = [IsStaffUser]

    def delete(self, _request, pk: int):
        deleted, _ = Address.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"error": "Address not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)
