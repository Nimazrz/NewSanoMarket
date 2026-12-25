from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CategoriesView,
    CommentViewSet,
    ProductViewSet,
    RateProductView,
    RelatedProductsView,
)

router = DefaultRouter()
router.register("products", ProductViewSet, basename="product")
router.register("comments", CommentViewSet, basename="comment")

urlpatterns = [
    path("categories/", CategoriesView.as_view(), name="categories"),
    path("related_products/<int:product_id>", RelatedProductsView.as_view(), name="related_products"),
    path("related_products/<int:product_id>/", RelatedProductsView.as_view(), name="related_products_slash"),
    path("rate_product/", RateProductView.as_view(), name="rate_product"),
    path("", include(router.urls)),
]
