from rest_framework import serializers
from .models import Address, CustomUser


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = ["id", "province", "city", "postal_code", "address", "custom_user"]
        read_only_fields = ["id", "custom_user"]


class SignupSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=11)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_null=True, allow_blank=True)
    password = serializers.CharField(write_only=True)
    password2 = serializers.CharField(write_only=True)
    is_seller = serializers.BooleanField(default=False, required=False)
    national_code = serializers.CharField(
        max_length=20, required=False, allow_null=True, allow_blank=True
    )

    def validate_phone(self, value):
        v = value.strip()
        if not v.isdigit() or len(v) > 11:
            raise serializers.ValidationError("Phone must be numeric and up to 11 digits.")
        if CustomUser.objects.filter(phone=v).exists():
            raise serializers.ValidationError("User with this phone already exists.")
        return v

    def validate_email(self, value):
        if value in (None, ""):
            return None
        v = value.strip()
        if CustomUser.objects.filter(email=v).exists():
            raise serializers.ValidationError("User with this email already exists.")
        return v

    def validate(self, attrs):
        if attrs.get("password") != attrs.get("password2"):
            raise serializers.ValidationError({"password": ["passwords must match"]})
        if attrs.get("is_seller") and not (attrs.get("national_code") or "").strip():
            raise serializers.ValidationError(
                {"national_code": ["National code is required for sellers"]}
            )
        return attrs

    def create(self, validated_data):
        is_seller = bool(validated_data.get("is_seller", False))
        national_code = (
            (validated_data.get("national_code") or "").strip() or None
            if is_seller
            else None
        )
        return CustomUser.objects.create_user(
            phone=validated_data["phone"],
            password=validated_data["password"],
            first_name=validated_data["first_name"].strip(),
            last_name=validated_data["last_name"].strip(),
            email=validated_data.get("email") or None,
            is_seller=is_seller,
            national_code=national_code,
        )


class ProfileSerializer(serializers.ModelSerializer):
    addresses = AddressSerializer(many=True, read_only=True)

    class Meta:
        model = CustomUser
        fields = [
            "id",
            "phone",
            "first_name",
            "last_name",
            "email",
            "national_code",
            "is_seller",
            "is_staff",
            "addresses",
        ]
