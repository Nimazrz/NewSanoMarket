from django.db.models import Avg, Case, F, IntegerField, When
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from .filters import ProductFilter
from .models import Comment, Product, ProductInfo, ProductRating
from .serializers import (
    CommentSerializer,
    ProductRatingSerializer,
    ProductSerializer,
    RelatedProductSerializer,
)
from .signals import compute_offer_price


class CategoriesView(APIView):
    permission_classes = [AllowAny]

    def get(self, _request):
        return Response([{"key": k, "label": label} for k, label in Product.CATEGORY_CHOICES])


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter
    search_fields = ["name", "description"]
    ordering_fields = ["ordering_price", "sold_count", "average_rating"]
    ordering = ["created_at"]

    def get_queryset(self):
        return (
            Product.objects.all()
            .prefetch_related("info", "images", "comments", "ratings")
            .annotate(
                average_rating=Avg("ratings__stars"),
                ordering_price=Case(
                    When(offer_price__gt=0, then=F("offer_price")),
                    default=F("price"),
                    output_field=IntegerField(),
                ),
            )
            .order_by("created_at")
        )

    def create(self, request, *args, **kwargs):
        if not request.user.is_seller:
            return Response({"error": "You are not seller!"}, status=status.HTTP_400_BAD_REQUEST)
        name = str(request.data.get("name", "")).strip()
        if not name:
            return Response({"name": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)
        if Product.objects.filter(name=name, owner=request.user).exists():
            return Response(
                {"error": "You already have a product with this name."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        category = str(request.data.get("category", "electronics"))
        valid_keys = {k for k, _ in Product.CATEGORY_CHOICES}
        if category not in valid_keys:
            return Response({"category": ["Invalid category choice."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            price = int(request.data.get("price"))
            offer, offer_price = compute_offer_price(price, request.data.get("offer"))
        except (TypeError, ValueError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        inventory = max(0, int(request.data.get("inventory", 0) or 0))
        description = request.data.get("description")
        product = Product.objects.create(
            name=name,
            owner=request.user,
            category=category,
            price=price,
            offer=offer,
            offer_price=offer_price,
            inventory=inventory,
            description=str(description) if description is not None else None,
        )
        info_list = request.data.get("info")
        if isinstance(info_list, list):
            for item in info_list:
                if isinstance(item, dict):
                    ProductInfo.objects.create(
                        product=product,
                        title=item.get("title"),
                        text=item.get("text"),
                    )
        return Response(
            ProductSerializer(product, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    def _check_owner_and_seller(self, request, product: Product):
        if product.owner_id != request.user.id:
            return Response(
                {"error": "You are not owner of this product!"},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not request.user.is_seller:
            return Response({"error": "You are not seller!"}, status=status.HTTP_400_BAD_REQUEST)
        return None

    def update(self, request, *args, **kwargs):
        product = self.get_object()
        denied = self._check_owner_and_seller(request, product)
        if denied:
            return denied
        if "name" in request.data:
            product.name = str(request.data["name"]).strip()
        if "category" in request.data:
            valid_keys = {k for k, _ in Product.CATEGORY_CHOICES}
            if request.data["category"] not in valid_keys:
                return Response(
                    {"category": ["Invalid category choice."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            product.category = request.data["category"]
        if "description" in request.data:
            d = request.data["description"]
            product.description = None if d is None else str(d)
        if "inventory" in request.data:
            product.inventory = max(0, int(request.data["inventory"]))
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
        if isinstance(request.data.get("info"), list):
            product.info.all().delete()
            for item in request.data["info"]:
                if isinstance(item, dict):
                    ProductInfo.objects.create(
                        product=product,
                        title=item.get("title"),
                        text=item.get("text"),
                    )
        return Response(ProductSerializer(product, context={"request": request}).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        product = self.get_object()
        denied = self._check_owner_and_seller(request, product)
        if denied:
            return denied
        product.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RelatedProductsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, product_id: int):
        product = Product.objects.filter(pk=product_id).first()
        if not product:
            return Response([])
        related = (
            Product.objects.filter(category=product.category)
            .exclude(pk=product.pk)
            .prefetch_related("images")[:10]
        )
        return Response(
            RelatedProductSerializer(related, many=True, context={"request": request}).data
        )


class RateProductView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ProductRatingSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        product = serializer.validated_data["product"]
        stars = serializer.validated_data["stars"]
        if ProductRating.objects.filter(product=product, user=request.user).exists():
            return Response(
                {"detail": "You have already rated this product."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        rating = ProductRating.objects.create(
            product=product, user=request.user, stars=stars
        )
        return Response(
            {"product": rating.product_id, "stars": rating.stars},
            status=status.HTTP_201_CREATED,
        )


class CommentViewSet(viewsets.ModelViewSet):
    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    pagination_class = None

    def get_queryset(self):
        qs = Comment.objects.all().order_by("-created_at")
        product_id = self.request.query_params.get("product")
        if product_id:
            qs = qs.filter(product_id=product_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def destroy(self, request, *args, **kwargs):
        comment = self.get_object()
        if comment.user_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to delete this comment."},
                status=status.HTTP_403_FORBIDDEN,
            )
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
