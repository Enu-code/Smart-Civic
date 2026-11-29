"""
Users app models: User, UserProfile, OTPVerification, LoginActivity.
Custom AbstractBaseUser with role-based access control.
"""
import uuid
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserRole(models.TextChoices):
    CITIZEN = "CITIZEN", "Citizen"
    MODERATOR = "MODERATOR", "Moderator"
    AUTHORITY = "AUTHORITY", "Authority"
    SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
    WORKER = "WORKER", "Worker"


class UserManager(BaseUserManager):
    """Custom manager for User model (email as username)."""

    def create_user(self, email: str, password: str = None, **extra_fields):
        if not email:
            raise ValueError("Email address is required")
        email = self.normalize_email(email)
        extra_fields.setdefault("role", UserRole.CITIZEN)
        extra_fields.setdefault("is_active", True)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_moderator(self, email: str, password: str, **extra_fields):
        extra_fields["role"] = UserRole.MODERATOR
        return self.create_user(email, password, **extra_fields)

    def create_authority(self, email: str, password: str, **extra_fields):
        extra_fields["role"] = UserRole.AUTHORITY
        return self.create_user(email, password, **extra_fields)

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields["role"] = UserRole.SUPER_ADMIN
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        extra_fields["is_email_verified"] = True
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """
    Custom user model for SmartSphere.
    Uses email as the primary identifier instead of username.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    phone = models.CharField(max_length=15, unique=True, null=True, blank=True, db_index=True)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.CITIZEN,
        db_index=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)
    is_staff = models.BooleanField(default=False)
    is_email_verified = models.BooleanField(default=False)
    is_phone_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    last_login_at = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    class Meta:
        db_table = "users"
        verbose_name = "User"
        verbose_name_plural = "Users"
        indexes = [
            models.Index(fields=["email", "is_active"]),
            models.Index(fields=["role", "is_active"]),
        ]

    def __str__(self):
        return f"{self.get_full_name()} <{self.email}>"

    def get_full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    def get_short_name(self) -> str:
        return self.first_name

    @property
    def is_citizen(self) -> bool:
        return self.role == UserRole.CITIZEN

    @property
    def is_moderator(self) -> bool:
        return self.role == UserRole.MODERATOR

    @property
    def is_authority(self) -> bool:
        return self.role == UserRole.AUTHORITY

    @property
    def is_super_admin(self) -> bool:
        return self.role == UserRole.SUPER_ADMIN

    @property
    def is_worker(self) -> bool:
        return self.role == UserRole.WORKER

    @property
    def is_staff_member(self) -> bool:
        return self.role in (UserRole.MODERATOR, UserRole.AUTHORITY, UserRole.SUPER_ADMIN, UserRole.WORKER)


class WorkerProfile(models.Model):
    """
    Operations profile for field workers created by an administrator.

    Rating policy (cumulative points, displayed as ★ score):
      - On-time completion (approved at/before deadline): +1.0 point
      - Late completion (approved after deadline):         +0.25 point
    Workers are sorted by -rating_score, -on_time_completions, active_jobs_count.
    """

    PROFESSION_CHOICES = [
        ("Plumber", "Plumber"),
        ("Electrician", "Electrician"),
        ("Rajmistri", "Rajmistri (Mason)"),
        ("Engineer", "Engineer"),
        ("Sanitation Worker", "Sanitation Worker"),
        ("Garbage Lead", "Garbage Lead"),
        ("Road & Pothole Crew", "Road & Pothole Crew"),
        ("Drainage Crew", "Drainage Crew"),
        ("Park Caretaker", "Park Caretaker"),
        ("General Technician", "General Technician"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="worker_profile")
    profession = models.CharField(max_length=100, db_index=True)
    rating_score = models.FloatField(default=0.0)
    on_time_completions = models.PositiveIntegerField(default=0)
    total_completed = models.PositiveIntegerField(default=0)
    is_available = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "worker_profiles"
        indexes = [
            models.Index(fields=["profession", "is_available"]),
        ]

    def __str__(self):
        return f"{self.user.get_full_name()} • {self.profession}"

    @property
    def active_jobs_count(self) -> int:
        from apps.complaints.models import Complaint, ComplaintStatus
        return Complaint.objects.filter(
            assigned_worker=self.user,
            is_deleted=False,
            status__in=[
                ComplaintStatus.ASSIGNED,
                ComplaintStatus.PROCESSING,
                ComplaintStatus.PENDING_VERIFICATION,
            ],
        ).count()


class UserProfile(models.Model):
    """Extended profile information for a User."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    bio = models.TextField(max_length=500, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)
    pincode = models.CharField(max_length=10, blank=True)
    address = models.TextField(blank=True)
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    total_complaints = models.PositiveIntegerField(default=0)
    resolved_complaints = models.PositiveIntegerField(default=0)
    reputation_score = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "user_profiles"
        verbose_name = "User Profile"

    def __str__(self):
        return f"Profile of {self.user.email}"


class OTPVerification(models.Model):
    """OTP records for email/phone verification and password reset."""

    class OTPPurpose(models.TextChoices):
        EMAIL_VERIFICATION = "EMAIL_VERIFICATION", "Email Verification"
        PHONE_VERIFICATION = "PHONE_VERIFICATION", "Phone Verification"
        PASSWORD_RESET = "PASSWORD_RESET", "Password Reset"
        LOGIN_2FA = "LOGIN_2FA", "Login 2FA"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="otps")
    otp_hash = models.CharField(max_length=256)  # Store bcrypt hash, not plain OTP
    purpose = models.CharField(max_length=30, choices=OTPPurpose.choices)
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "otp_verifications"
        indexes = [
            models.Index(fields=["user", "purpose", "is_used"]),
            models.Index(fields=["expires_at"]),
        ]

    def is_expired(self) -> bool:
        return timezone.now() > self.expires_at

    def is_valid(self) -> bool:
        return not self.is_used and not self.is_expired() and self.attempts < 5

    def __str__(self):
        return f"OTP[{self.purpose}] for {self.user.email}"


class LoginActivity(models.Model):
    """Audit log for all login attempts."""

    class LoginStatus(models.TextChoices):
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        LOCKED = "LOCKED", "Locked"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="login_activities", null=True, blank=True
    )
    email_attempted = models.CharField(max_length=254)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=LoginStatus.choices)
    failure_reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "login_activities"
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["ip_address", "created_at"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"Login[{self.status}] {self.email_attempted} @ {self.created_at}"
