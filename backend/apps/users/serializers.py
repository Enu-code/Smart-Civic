"""
Users app serializers.
"""
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
import phonenumbers
from phonenumbers import PhoneNumberFormat

from .models import LoginActivity, OTPVerification, User, UserProfile


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            "bio", "city", "state", "pincode", "address",
            "latitude", "longitude", "total_complaints",
            "resolved_complaints", "reputation_score", "avatar",
        ]
        read_only_fields = ["total_complaints", "resolved_complaints", "reputation_score"]


class UserSerializer(serializers.ModelSerializer):
    """Read-only user representation."""

    profile = UserProfileSerializer(read_only=True)
    full_name = serializers.SerializerMethodField()
    worker_profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "phone", "first_name", "last_name", "full_name",
            "role", "is_email_verified", "is_phone_verified",
            "created_at", "last_login_at", "profile", "worker_profile",
        ]
        read_only_fields = ["id", "email", "role", "created_at", "last_login_at"]

    def get_full_name(self, obj) -> str:
        return obj.get_full_name()

    def get_worker_profile(self, obj):
        from .models import UserRole
        from .staff_serializers import WorkerProfileSummarySerializer

        if obj.role != UserRole.WORKER:
            return None
        profile = getattr(obj, "worker_profile", None)
        if profile is None:
            return None
        return WorkerProfileSummarySerializer(profile).data


class RegisterSerializer(serializers.Serializer):
    """User registration input."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=32)

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.lower()

    def validate_phone(self, value):
        try:
            parsed = phonenumbers.parse(value, "IN")
        except phonenumbers.NumberParseException:
            raise serializers.ValidationError("Enter a valid phone number with its country code.")
        if not phonenumbers.is_valid_number(parsed):
            raise serializers.ValidationError("Enter a valid phone number with its country code.")
        normalized = phonenumbers.format_number(parsed, PhoneNumberFormat.E164)
        if User.objects.filter(phone=normalized).exists():
            raise serializers.ValidationError("Account with this phone number already exists. Please Sign In.")
        return normalized

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs


class LoginSerializer(serializers.Serializer):
    """Login with the existing account email or verified phone identifier."""

    identifier = serializers.CharField(required=False, allow_blank=False, max_length=254)
    email = serializers.EmailField(required=False)
    phone = serializers.CharField(required=False, allow_blank=False, max_length=15)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = attrs.get("identifier") or attrs.get("email") or attrs.get("phone")
        if not identifier:
            raise serializers.ValidationError({"identifier": "Enter your account email or phone number."})
        attrs["identifier"] = identifier.strip()
        return attrs


class TokenResponseSerializer(serializers.Serializer):
    """JWT token pair response."""

    access = serializers.CharField()
    refresh = serializers.CharField()


class OTPRequestSerializer(serializers.Serializer):
    """Request an OTP."""

    purpose = serializers.ChoiceField(choices=OTPVerification.OTPPurpose.choices)


class OTPVerifySerializer(serializers.Serializer):
    """Verify an OTP."""

    otp = serializers.CharField(min_length=6, max_length=6)
    purpose = serializers.ChoiceField(choices=OTPVerification.OTPPurpose.choices)


class PasswordChangeSerializer(serializers.Serializer):
    """Change password (authenticated)."""

    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_new_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_new_password"]:
            raise serializers.ValidationError({"confirm_new_password": "Passwords do not match."})
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    """Request password reset OTP."""

    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Confirm password reset with OTP."""

    email = serializers.EmailField()
    otp = serializers.CharField(min_length=6, max_length=6)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class UpdateProfileSerializer(serializers.ModelSerializer):
    """Update user profile."""

    class Meta:
        model = UserProfile
        fields = ["bio", "city", "state", "pincode", "address", "latitude", "longitude", "avatar"]


class LoginActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = LoginActivity
        fields = ["id", "ip_address", "user_agent", "status", "failure_reason", "created_at"]
