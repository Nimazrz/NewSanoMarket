"""Root URL configuration for SanoMarket DRF backend + JS frontend."""
from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path

from . import frontend_views

admin_path = settings.ADMIN_PANEL_PATH


def api_not_found(_request, _rest=""):
    return JsonResponse({"detail": "Not found."}, status=404)


urlpatterns = [
    path("django-admin/", admin.site.urls),
    # API routes (exact parity with JS frontend public/scripts/*.js)
    path("api", frontend_views.api_directory),
    path("api/", frontend_views.api_directory),
    path("api/token/", include("account.token_urls")),
    path("api/account/", include("account.urls")),
    path("api/market/", include("market.urls")),
    path("api/cart/", include("cart.urls")),
    path("api/orders/", include("orders.urls")),
    path("api/admin/", include("admin_panel.urls")),
    re_path(r"^api/(?P<_rest>.*)$", api_not_found),
    # Private Admin DB Control Panel UI
    path(f"{admin_path}", frontend_views.serve_private_admin),
    path(f"{admin_path}/", frontend_views.serve_private_admin),
    # Media files
    re_path(r"^media/(?P<path>.*)$", frontend_views.serve_media),
    # JS frontend (public/)
    path("", frontend_views.serve_frontend),
    re_path(r"^(?P<path>.+)$", frontend_views.serve_frontend),
]
