import random
import uuid

from django.contrib.auth import login as django_login, logout as django_logout
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Address, CustomUser
from .otp_store import otp_store
from .serializers import AddressSerializer, ProfileSerializer, SignupSerializer


class PhoneTokenObtainPairView(TokenObtainPairView):
    """Obtain JWT pair via phone + password and also persist session cookie."""

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            phone = str(request.data.get("phone", "")).strip()
            user = CustomUser.objects.filter(phone=phone).first()
            if user:
                user.last_login = timezone.now()
                user.save(update_fields=["last_login"])
                django_login(request, user)
        return response


class SignupView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        user = serializer.save()
        return Response(
            {
                "id": user.id,
                "phone": user.phone,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "email": user.email,
                "is_seller": user.is_seller,
            },
            status=status.HTTP_201_CREATED,
        )


class SigninSMSView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        phone = str(request.data.get("phone", "")).strip()
        if not phone or not phone.isdigit():
            return Response(
                {"phone": ["phone field is not valid"]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if otp_store.exists(f"verify_{phone}"):
            return Response({"message": "Your code has been sent already"})
        user = CustomUser.objects.filter(phone=phone).first()
        if not user:
            return Response(
                {"message": "You have not signed up"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        code = str(random.randint(1000, 9999))
        temp_id = str(uuid.uuid4())
        otp_store.set(f"verify_{temp_id}", {"phone": phone, "code": code}, ttl_seconds=120)
        return Response(
            {
                "message": "The code has been sent",
                "verify_token": temp_id,
                "dev_code": code,
            }
        )


class VerifyCodeView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        code = str(request.data.get("code", "")).strip()
        verify_token = str(request.data.get("verify_token", "")).strip()
        if not verify_token:
            return Response(
                {"message": "token has not been sent! try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not code:
            return Response(
                {"code": ["This field is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        key = f"verify_{verify_token}"
        entry = otp_store.get(key)
        if not entry:
            return Response(
                {"message": "Code does not exist or expired"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if entry.get("code") != code:
            return Response(
                {"message": "Wrong code"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = CustomUser.objects.filter(phone=entry.get("phone")).first()
        if not user:
            return Response({"message": "User not found"}, status=status.HTTP_404_NOT_FOUND)
        otp_store.delete(key)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        django_login(request, user)
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "message": "Code verified",
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            }
        )


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({"detail": "Not authenticated"}, status=status.HTTP_400_BAD_REQUEST)
        django_logout(request)
        return Response({"message": "you have logged out succesfully"})


class AuthUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"id": request.user.id, "phone": request.user.phone})


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(ProfileSerializer(request.user).data)


class AddressViewSet(viewsets.ModelViewSet):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Address.objects.filter(custom_user=self.request.user).order_by("created_at")

    def perform_create(self, serializer):
        serializer.save(custom_user=self.request.user)
