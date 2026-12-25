from django.urls import path

from .views import (
    AdminAddressDetailView,
    AdminAddressesView,
    AdminCommentDetailView,
    AdminCommentsView,
    AdminOrderDetailView,
    AdminOrdersView,
    AdminOverviewView,
    AdminProductDetailView,
    AdminProductsView,
    AdminRatingDetailView,
    AdminRatingsView,
    AdminUserDetailView,
    AdminUsersView,
)

urlpatterns = [
    path("overview/", AdminOverviewView.as_view(), name="admin_overview"),
    path("users/", AdminUsersView.as_view(), name="admin_users"),
    path("users/<int:pk>/", AdminUserDetailView.as_view(), name="admin_user_detail"),
    path("products/", AdminProductsView.as_view(), name="admin_products"),
    path("products/<int:pk>/", AdminProductDetailView.as_view(), name="admin_product_detail"),
    path("orders/", AdminOrdersView.as_view(), name="admin_orders"),
    path("orders/<int:pk>/", AdminOrderDetailView.as_view(), name="admin_order_detail"),
    path("comments/", AdminCommentsView.as_view(), name="admin_comments"),
    path("comments/<int:pk>/", AdminCommentDetailView.as_view(), name="admin_comment_detail"),
    path("ratings/", AdminRatingsView.as_view(), name="admin_ratings"),
    path("ratings/<int:pk>/", AdminRatingDetailView.as_view(), name="admin_rating_detail"),
    path("addresses/", AdminAddressesView.as_view(), name="admin_addresses"),
    path("addresses/<int:pk>/", AdminAddressDetailView.as_view(), name="admin_address_detail"),
]
