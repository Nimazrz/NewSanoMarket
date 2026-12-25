"""Serve the SanoMarket JS frontend (public/), /media/, private admin panel, and /api directory."""
import mimetypes
from pathlib import Path
from django.conf import settings
from django.http import FileResponse, Http404, JsonResponse
from django.views.decorators.http import require_GET

from account.models import CustomUser
from market.models import Comment, Product
from orders.models import Order

API_ENDPOINTS = [
    {"method": "POST", "path": "/api/token/", "desc": "Obtain JWT access/refresh pair (phone, password)"},
    {"method": "POST", "path": "/api/token/refresh/", "desc": "Refresh JWT access token"},
    {"method": "POST", "path": "/api/account/signup/", "desc": "Register user (buyer or seller)"},
    {"method": "POST", "path": "/api/account/signin/", "desc": "Request mock SMS verification code"},
    {"method": "POST", "path": "/api/account/verify_code/", "desc": "Verify code and issue JWT tokens"},
    {"method": "POST", "path": "/api/account/logout/", "desc": "Log out current session"},
    {"method": "GET", "path": "/api/account/auth/user/", "desc": "Get authenticated user summary"},
    {"method": "GET", "path": "/api/account/profile/", "desc": "Get profile and saved addresses"},
    {"method": "GET/POST/PUT/DELETE", "path": "/api/account/address/", "desc": "Manage user addresses"},
    {"method": "GET", "path": "/api/market/categories/", "desc": "List 14 product categories"},
    {"method": "GET/POST/PUT/DELETE", "path": "/api/market/products/", "desc": "Products CRUD with filter, search, ordering, pagination"},
    {"method": "GET", "path": "/api/market/related_products/<product_id>", "desc": "Related products in same category"},
    {"method": "POST", "path": "/api/market/rate_product/", "desc": "Rate product (1-5 stars)"},
    {"method": "GET/POST/DELETE", "path": "/api/market/comments/", "desc": "Product comments"},
    {"method": "GET", "path": "/api/cart/cart/", "desc": "View session shopping cart"},
    {"method": "POST", "path": "/api/cart/cart/add/", "desc": "Add item to cart"},
    {"method": "POST", "path": "/api/cart/cart/decrease/", "desc": "Decrease item quantity"},
    {"method": "POST", "path": "/api/cart/cart/remove-item/", "desc": "Remove item from cart"},
    {"method": "POST", "path": "/api/cart/cart/clear/", "desc": "Clear cart"},
    {"method": "POST", "path": "/api/cart/cart/create-order/", "desc": "Checkout cart into an order"},
    {"method": "GET/POST/PUT/DELETE", "path": "/api/orders/orders/", "desc": "Manage buyer orders"},
    {"method": "POST", "path": "/api/orders/payment/request/", "desc": "Start simulated ZarinPal sandbox payment"},
    {"method": "GET", "path": "/api/orders/payment/verify/", "desc": "Verify simulated payment & update inventory"},
]

NO_CACHE_EXTS = {".html", ".css", ".js", ".mjs"}
CACHE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".woff", ".woff2", ".ttf", ".ico"}


def _safe_file_response(base_dir: Path, rel_path: str) -> FileResponse:
    target = (base_dir / rel_path).resolve()
    base_resolved = base_dir.resolve()
    if not target.is_relative_to(base_resolved) or not target.is_file():
        raise Http404("File not found.")
    content_type, _ = mimetypes.guess_type(str(target))
    response = FileResponse(open(target, "rb"), content_type=content_type or "application/octet-stream")
    ext = target.suffix.lower()
    if ext in NO_CACHE_EXTS:
        response["Cache-Control"] = "no-cache"
    elif ext in CACHE_EXTS:
        response["Cache-Control"] = "public, max-age=604800"
    return response


@require_GET
def api_directory(_request):
    return JsonResponse(
        {
            "name": "SanoMarket API",
            "runtime": "Python / Django REST Framework (DRF)",
            "storage": "PostgreSQL" if "postgresql" in settings.DATABASES["default"]["ENGINE"] else "SQLite",
            "counts": {
                "users": CustomUser.objects.count(),
                "products": Product.objects.count(),
                "comments": Comment.objects.count(),
                "orders": Order.objects.count(),
            },
            "endpoints": API_ENDPOINTS,
        }
    )


@require_GET
def serve_private_admin(_request):
    resp = _safe_file_response(settings.PRIVATE_DIR, "admin.html")
    resp["X-Robots-Tag"] = "noindex, nofollow"
    return resp


@require_GET
def serve_media(_request, path: str):
    return _safe_file_response(settings.MEDIA_ROOT, path)


@require_GET
def serve_frontend(_request, path: str = ""):
    if not path or path.endswith("/"):
        rel = f"{path}index.html" if path else "index.html"
        return _safe_file_response(settings.FRONTEND_DIR, rel)
    target = (settings.FRONTEND_DIR / path).resolve()
    if not target.is_relative_to(settings.FRONTEND_DIR.resolve()):
        raise Http404("Not found.")
    if target.is_dir():
        return _safe_file_response(settings.FRONTEND_DIR, f"{path}/index.html")
    if target.is_file():
        return _safe_file_response(settings.FRONTEND_DIR, path)
    raise Http404("Not found.")
