from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AddressViewSet,
    AuthUserView,
    LogoutView,
    ProfileView,
    SigninSMSView,
    SignupView,
    VerifyCodeView,
)

router = DefaultRouter()
router.register("address", AddressViewSet, basename="address")

urlpatterns = [
    path("signup/", SignupView.as_view(), name="signup"),
    path("signin/", SigninSMSView.as_view(), name="signin"),
    path("verify_code/", VerifyCodeView.as_view(), name="verify_code"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("auth/user/", AuthUserView.as_view(), name="auth_user"),
    path("profile/", ProfileView.as_view(), name="profile"),
    path("", include(router.urls)),
]
