"""
Users app views — Authentication and user management endpoints.
"""
import logging

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.viewsets import GenericViewSet

from utils.permissions import IsAuthority, IsSuperAdmin
from utils.response import (
    created_response,
    error_response,
    success_response,
    validation_error_response,
)
from .models import OTPVerification, User
from .serializers import (
    LoginActivitySerializer,
    LoginSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    TokenResponseSerializer,
    UpdateProfileSerializer,
    UserSerializer,
)
from .services import AuthService, OTPService, UserService

logger = logging.getLogger("smartsphere")


class AuthViewSet(GenericViewSet):
    """
    Authentication endpoints: register, login, logout, refresh, OTP, password reset.
    """

    permission_classes = [AllowAny]

    def get_client_ip(self, request) -> str:
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        if x_forwarded_for:
            return x_forwarded_for.split(",")[0].strip()
        return request.META.get("REMOTE_ADDR", "")

    @extend_schema(request=RegisterSerializer, responses={201: UserSerializer}, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="register")
    def register(self, request):
        """Register a new citizen account."""
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            user = AuthService.register_user(
                email=data["email"],
                password=data["password"],
                first_name=data["first_name"],
                last_name=data["last_name"],
                phone=data.get("phone"),
            )
        except ValueError as e:
            return error_response(str(e))

        # Send verification OTP
        try:
            OTPService.generate_and_send(user, OTPVerification.OTPPurpose.EMAIL_VERIFICATION)
        except Exception:
            # Email delivery is ancillary; a saved account remains a successful
            # registration even while the optional worker/broker is unavailable.
            logger.warning("Could not queue registration verification email for %s", user.id, exc_info=True)

        return created_response(
            data=UserSerializer(user).data,
            message="Account created successfully. Please verify your email.",
        )

    @extend_schema(request=LoginSerializer, responses={200: TokenResponseSerializer}, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="login")
    def login(self, request):
        """Authenticate and receive JWT tokens."""
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            tokens = AuthService.login_user(
                email=data["identifier"],
                password=data["password"],
                ip_address=self.get_client_ip(request),
                user_agent=request.META.get("HTTP_USER_AGENT", ""),
                request=request,
            )
        except ValueError as e:
            return error_response(str(e), status_code=status.HTTP_401_UNAUTHORIZED)

        return success_response(data=tokens, message="Login successful")

    @extend_schema(tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="logout", permission_classes=[IsAuthenticated])
    def logout(self, request):
        """Blacklist refresh token to force logout."""
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return error_response("Refresh token is required.")
        try:
            AuthService.logout_user(refresh_token)
            return success_response(message="Logged out successfully")
        except Exception:
            return error_response("Invalid or expired token.")

    @extend_schema(tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="token/refresh")
    def token_refresh(self, request):
        """Get a new access token using the refresh token."""
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return error_response("Refresh token is required.")
        try:
            tokens = AuthService.refresh_tokens(refresh_token)
            return success_response(data=tokens, message="Token refreshed")
        except Exception:
            return error_response("Invalid or expired refresh token.", status_code=status.HTTP_401_UNAUTHORIZED)

    @extend_schema(request=OTPRequestSerializer, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="otp/request", permission_classes=[IsAuthenticated])
    def request_otp(self, request):
        """Request an OTP for email/phone verification or 2FA."""
        serializer = OTPRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        OTPService.generate_and_send(request.user, serializer.validated_data["purpose"])
        return success_response(message="OTP sent successfully. Valid for 5 minutes.")

    @extend_schema(request=OTPVerifySerializer, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="otp/verify", permission_classes=[IsAuthenticated])
    def verify_otp(self, request):
        """Verify OTP to confirm email/phone or complete 2FA."""
        serializer = OTPVerifySerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        verified = OTPService.verify_otp(request.user, data["otp"], data["purpose"])
        if not verified:
            return error_response("Invalid or expired OTP.", status_code=status.HTTP_400_BAD_REQUEST)

        # Update verification flags
        if data["purpose"] == OTPVerification.OTPPurpose.EMAIL_VERIFICATION:
            request.user.is_email_verified = True
            request.user.save(update_fields=["is_email_verified"])
        elif data["purpose"] == OTPVerification.OTPPurpose.PHONE_VERIFICATION:
            request.user.is_phone_verified = True
            request.user.save(update_fields=["is_phone_verified"])

        return success_response(message="Verification successful")

    @extend_schema(request=PasswordResetRequestSerializer, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="password/reset/request")
    def password_reset_request(self, request):
        """Request password reset OTP by email."""
        serializer = PasswordResetRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        email = serializer.validated_data["email"]
        try:
            user = User.objects.get(email=email, is_active=True)
            OTPService.generate_and_send(user, OTPVerification.OTPPurpose.PASSWORD_RESET)
        except User.DoesNotExist:
            pass  # Don't reveal if email exists

        return success_response(message="If an account exists, an OTP has been sent.")

    @extend_schema(request=PasswordResetConfirmSerializer, tags=["Auth"])
    @action(detail=False, methods=["post"], url_path="password/reset/confirm")
    def password_reset_confirm(self, request):
        """Confirm password reset with OTP."""
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            user = User.objects.get(email=data["email"], is_active=True)
            UserService.reset_password_with_otp(user, data["otp"], data["new_password"])
            return success_response(message="Password reset successfully.")
        except User.DoesNotExist:
            return error_response("User not found.")
        except ValueError as e:
            return error_response(str(e))


class UserViewSet(GenericViewSet):
    """
    User profile and management endpoints.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserSerializer}, tags=["Users"])
    @action(detail=False, methods=["get"], url_path="me")
    def me(self, request):
        """Get current authenticated user's profile."""
        serializer = UserSerializer(request.user)
        return success_response(data=serializer.data)

    @extend_schema(request=UpdateProfileSerializer, responses={200: UserSerializer}, tags=["Users"])
    @action(detail=False, methods=["patch"], url_path="me/profile")
    def update_profile(self, request):
        """Update current user's profile."""
        serializer = UpdateProfileSerializer(
            request.user.profile, data=request.data, partial=True
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        serializer.save()
        return success_response(
            data=UserSerializer(request.user).data,
            message="Profile updated successfully",
        )

    @extend_schema(request=PasswordChangeSerializer, tags=["Users"])
    @action(detail=False, methods=["post"], url_path="me/change-password")
    def change_password(self, request):
        """Change current user's password."""
        serializer = PasswordChangeSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            UserService.change_password(
                request.user, data["old_password"], data["new_password"]
            )
            return success_response(message="Password changed successfully.")
        except ValueError as e:
            return error_response(str(e))

    @extend_schema(responses={200: LoginActivitySerializer(many=True)}, tags=["Users"])
    @action(detail=False, methods=["get"], url_path="me/login-history")
    def login_history(self, request):
        """Get current user's login history (last 20 entries)."""
        activities = UserService.get_login_history(request.user, limit=20)
        return success_response(data=LoginActivitySerializer(activities, many=True).data)

    @extend_schema(responses={200: UserSerializer(many=True)}, tags=["Users"])
    @action(
        detail=False,
        methods=["get"],
        url_path="list",
        permission_classes=[IsAuthenticated, IsAuthority],
    )
    def list_users(self, request):
        """List all users (Authority+ only)."""
        from .models import UserRole
        from django.core.paginator import Paginator

        role_filter = request.query_params.get("role")
        qs = User.objects.select_related("profile").filter(is_active=True)
        if role_filter:
            qs = qs.filter(role=role_filter)

        serializer = UserSerializer(qs[:100], many=True)
        return success_response(data=serializer.data)
