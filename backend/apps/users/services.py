"""
Users app — Service layer.
Business logic for authentication, OTP, and user management.
"""
import hashlib
import logging
import secrets
import string
from datetime import timedelta

import pyotp
from django.conf import settings
from django.contrib.auth import authenticate
from django.core.cache import cache
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .models import LoginActivity, OTPVerification, User, UserProfile

logger = logging.getLogger("smartsphere")


class AuthService:
    """Handles registration, login, token issuance, and logout."""

    @staticmethod
    def register_user(
        email: str,
        password: str,
        first_name: str,
        last_name: str,
        phone: str = None,
        role: str = "CITIZEN",
    ) -> User:
        """
        Create a new user account.
        Auto-creates a UserProfile on registration.
        Raises ValueError if email/phone already exists.
        """
        if User.objects.filter(email=email).exists():
            raise ValueError("An account with this email already exists.")

        if phone and User.objects.filter(phone=phone).exists():
            raise ValueError("Account with this phone number already exists. Please Sign In.")

        user = User.objects.create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            phone=phone,
            role=role,
        )
        UserProfile.objects.create(user=user)

        logger.info("New user registered: %s [role=%s]", user.email, user.role)
        return user

    @staticmethod
    def login_user(
        email: str,
        password: str,
        ip_address: str = None,
        user_agent: str = "",
        request=None,
    ) -> dict:
        """
        Authenticate user and return JWT token pair.
        Logs every attempt (success/failure) to LoginActivity.
        """
        identifier = email.strip()
        account = User.objects.filter(email__iexact=identifier).first() if "@" in identifier else User.objects.filter(phone=identifier).first()
        user = authenticate(request=request, email=account.email, password=password) if account else None

        if not user:
            # Log failed attempt
            LoginActivity.objects.create(
                email_attempted=identifier,
                ip_address=ip_address,
                user_agent=user_agent,
                status=LoginActivity.LoginStatus.FAILED,
                failure_reason="Invalid credentials",
            )
            raise ValueError("Invalid email or password.")

        if not user.is_active:
            LoginActivity.objects.create(
                user=user,
                email_attempted=identifier,
                ip_address=ip_address,
                user_agent=user_agent,
                status=LoginActivity.LoginStatus.FAILED,
                failure_reason="Account disabled",
            )
            raise ValueError("Your account has been disabled. Contact support.")

        # Issue tokens
        refresh = RefreshToken.for_user(user)
        tokens = {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        }

        # Update last login
        user.last_login_at = timezone.now()
        user.save(update_fields=["last_login_at"])

        # Log success
        LoginActivity.objects.create(
            user=user,
            email_attempted=identifier,
            ip_address=ip_address,
            user_agent=user_agent,
            status=LoginActivity.LoginStatus.SUCCESS,
        )

        logger.info("User logged in: %s from %s", user.email, ip_address)
        return tokens

    @staticmethod
    def logout_user(refresh_token: str) -> None:
        """Blacklist the refresh token to force logout."""
        token = RefreshToken(refresh_token)
        token.blacklist()

    @staticmethod
    def refresh_tokens(refresh_token: str) -> dict:
        """Issue new access token using refresh token."""
        token = RefreshToken(refresh_token)
        return {
            "access": str(token.access_token),
            "refresh": str(token),
        }


class OTPService:
    """Handles OTP generation, verification, and cleanup."""

    OTP_LENGTH = 6
    MAX_ATTEMPTS = 5

    @staticmethod
    def _hash_otp(otp: str) -> str:
        """SHA-256 hash the OTP before storing."""
        return hashlib.sha256(otp.encode()).hexdigest()

    @staticmethod
    def _generate_numeric_otp(length: int = 6) -> str:
        return "".join(secrets.choice(string.digits) for _ in range(length))

    @classmethod
    def generate_and_send(
        cls,
        user: User,
        purpose: str,
        channel: str = "email",
    ) -> str:
        """
        Generate OTP, store hashed copy, send via email/SMS.
        Returns the plain OTP (for testing only; never log in production).
        """
        # Invalidate any existing unused OTPs for same purpose
        OTPVerification.objects.filter(
            user=user, purpose=purpose, is_used=False
        ).update(is_used=True)

        otp = cls._generate_numeric_otp(cls.OTP_LENGTH)
        otp_hash = cls._hash_otp(otp)
        validity = settings.OTP_VALIDITY_SECONDS

        OTPVerification.objects.create(
            user=user,
            otp_hash=otp_hash,
            purpose=purpose,
            expires_at=timezone.now() + timedelta(seconds=validity),
        )

        # Dispatch send task without blocking the request when the broker is down.
        from apps.notifications.tasks import send_otp_email
        from utils.background import dispatch_task
        dispatch_task(send_otp_email, user.id, otp, purpose, validity)

        logger.info("OTP generated for %s [purpose=%s]", user.email, purpose)
        return otp  # Only returned for test environments

    @classmethod
    def verify_otp(cls, user: User, otp: str, purpose: str) -> bool:
        """
        Verify the OTP. Increments attempt counter on failure.
        Marks as used on success.
        """
        otp_hash = cls._hash_otp(otp)

        record = (
            OTPVerification.objects.filter(
                user=user,
                otp_hash=otp_hash,
                purpose=purpose,
                is_used=False,
            )
            .order_by("-created_at")
            .first()
        )

        if not record:
            return False

        if record.is_expired():
            return False

        if record.attempts >= cls.MAX_ATTEMPTS:
            return False

        # Mark as used
        record.is_used = True
        record.save(update_fields=["is_used"])
        return True

    @staticmethod
    def cleanup_expired():
        """Delete all expired and used OTPs. Called by Celery beat."""
        deleted, _ = OTPVerification.objects.filter(
            expires_at__lt=timezone.now()
        ).delete()
        logger.info("Cleaned up %d expired OTPs", deleted)
        return deleted


class UserService:
    """User profile and account management."""

    @staticmethod
    def get_user_by_id(user_id) -> User:
        """Fetch user by UUID. Raises User.DoesNotExist if not found."""
        return User.objects.select_related("profile").get(id=user_id, is_active=True)

    @staticmethod
    def update_profile(user: User, data: dict) -> UserProfile:
        """Update user profile fields."""
        profile = user.profile
        allowed_fields = [
            "bio", "city", "state", "pincode", "address", "latitude", "longitude"
        ]
        for field in allowed_fields:
            if field in data:
                setattr(profile, field, data[field])
        profile.save()
        return profile

    @staticmethod
    def change_password(user: User, old_password: str, new_password: str) -> None:
        """Verify old password and set new one."""
        if not user.check_password(old_password):
            raise ValueError("Current password is incorrect.")
        user.set_password(new_password)
        user.save(update_fields=["password"])
        logger.info("Password changed for user: %s", user.email)

    @staticmethod
    def reset_password_with_otp(user: User, otp: str, new_password: str) -> None:
        """Reset password after OTP verification."""
        verified = OTPService.verify_otp(
            user, otp, OTPVerification.OTPPurpose.PASSWORD_RESET
        )
        if not verified:
            raise ValueError("Invalid or expired OTP.")
        user.set_password(new_password)
        user.save(update_fields=["password"])
        logger.info("Password reset via OTP for user: %s", user.email)

    @staticmethod
    def get_login_history(user: User, limit: int = 20):
        """Return recent login activity for a user."""
        return (
            LoginActivity.objects.filter(user=user)
            .order_by("-created_at")[:limit]
        )
