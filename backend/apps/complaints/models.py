"""
Complaints app models.
Core entity of SmartSphere — civic issue reports submitted by citizens.
"""
from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator

from utils.models import AuditedModel
from utils.validators import validate_image_file, validate_voice_audio


class ComplaintCategory(models.TextChoices):
    WASTE = "WASTE", "Waste & Garbage"
    POTHOLE = "POTHOLE", "Potholes & Roads"
    WATER_LEAKAGE = "WATER_LEAKAGE", "Water Leakage"
    STREETLIGHT = "STREETLIGHT", "Streetlight"
    PARKING = "PARKING", "Illegal Parking"
    ENVIRONMENT = "ENVIRONMENT", "Environmental Hazard"
    SEWAGE = "SEWAGE", "Sewage & Drainage"
    NOISE = "NOISE", "Noise Pollution"
    ENCROACHMENT = "ENCROACHMENT", "Encroachment"
    OTHER = "OTHER", "Other"


class ComplaintStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    ASSIGNED = "ASSIGNED", "Assigned"
    PROCESSING = "PROCESSING", "Processing"
    PENDING_VERIFICATION = "PENDING_VERIFICATION", "Pending Admin Verification"
    RESOLVED = "RESOLVED", "Resolved"
    REJECTED = "REJECTED", "Rejected"
    DUPLICATE = "DUPLICATE", "Marked as Duplicate"


class ComplaintSeverity(models.IntegerChoices):
    LOW = 1, "Low"
    MEDIUM = 2, "Medium"
    HIGH = 3, "High"
    CRITICAL = 4, "Critical"


class Complaint(AuditedModel):
    """
    Civic complaint submitted by a citizen.
    Supports geo-tagging, image upload, AI categorization, and full status lifecycle.
    """

    complaint_id = models.CharField(max_length=20, unique=True, db_index=True, editable=False)
    title = models.CharField(max_length=300)
    description = models.TextField(max_length=2000)
    voice_language = models.CharField(max_length=10, blank=True, choices=[("bn-IN", "Bengali"), ("hi-IN", "Hindi"), ("en-IN", "English")])
    voice_transcript = models.TextField(blank=True, max_length=2000)
    category = models.CharField(
        max_length=30,
        choices=ComplaintCategory.choices,
        default=ComplaintCategory.OTHER,
        db_index=True,
    )
    ai_category = models.CharField(
        max_length=30,
        choices=ComplaintCategory.choices,
        null=True,
        blank=True,
        help_text="AI-predicted category",
    )
    severity = models.IntegerField(
        choices=ComplaintSeverity.choices,
        default=ComplaintSeverity.MEDIUM,
        validators=[MinValueValidator(1), MaxValueValidator(4)],
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=ComplaintStatus.choices,
        default=ComplaintStatus.SUBMITTED,
        db_index=True,
    )

    # Submitter
    submitted_by = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="complaints",
    )

    # Department assignment
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="complaints",
    )
    assigned_to = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_complaints",
        limit_choices_to={"role__in": ["AUTHORITY", "MODERATOR"]},
    )
    assigned_at = models.DateTimeField(null=True, blank=True)

    # Field-worker assignment & completion verification
    assigned_worker = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="worker_tasks",
        limit_choices_to={"role": "WORKER"},
    )
    deadline_at = models.DateTimeField(null=True, blank=True)
    after_photo = models.ImageField(
        upload_to="completions/%Y/%m/",
        null=True,
        blank=True,
        validators=[validate_image_file],
    )
    completion_notes = models.TextField(blank=True, max_length=2000)
    worker_completed_at = models.DateTimeField(null=True, blank=True)
    completed_on_time = models.BooleanField(null=True, blank=True)
    rework_count = models.PositiveIntegerField(default=0)

    # Location — 12 total digits / 7 decimal places comfortably holds any GPS
    # coordinate (max 180.0000000 = 10 digits) at sub-meter precision.
    latitude = models.DecimalField(max_digits=12, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=12, decimal_places=7, null=True, blank=True)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=100, blank=True, db_index=True)
    state = models.CharField(max_length=100, blank=True)
    pincode = models.CharField(max_length=10, blank=True)

    # Media
    image = models.ImageField(
        upload_to="complaints/%Y/%m/",
        null=True,
        blank=True,
        validators=[validate_image_file],
    )
    image_url = models.URLField(blank=True, help_text="S3 signed URL cache")
    voice_audio = models.FileField(upload_to="reports/audio/%Y/%m/", null=True, blank=True, validators=[validate_voice_audio])

    # AI & Duplicate detection
    ai_summary = models.TextField(blank=True, help_text="AI-generated summary")
    is_duplicate = models.BooleanField(default=False, db_index=True)
    duplicate_of = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="duplicates",
    )
    ai_confidence_score = models.FloatField(null=True, blank=True)
    damage_detection = models.JSONField(null=True, blank=True, help_text="Normalized Roboflow road-damage detection result")

    # Resolution
    resolution_notes = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolution_time_hours = models.FloatField(null=True, blank=True)

    # Engagement
    upvotes = models.PositiveIntegerField(default=0)
    views = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "complaints"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "category"]),
            models.Index(fields=["submitted_by", "status"]),
            models.Index(fields=["department", "status"]),
            models.Index(fields=["city", "status", "category"]),
            models.Index(fields=["latitude", "longitude"]),
            models.Index(fields=["created_at", "status"]),
            models.Index(fields=["severity", "status"]),
        ]

    def __str__(self):
        return f"[{self.complaint_id}] {self.title} ({self.status})"

    def save(self, *args, **kwargs):
        if not self.complaint_id:
            self.complaint_id = self._generate_complaint_id()
        super().save(*args, **kwargs)

    @staticmethod
    def _generate_complaint_id() -> str:
        import random, string
        prefix = "SS"
        suffix = "".join(random.choices(string.digits, k=8))
        return f"{prefix}{suffix}"


class ComplaintAuditLog(models.Model):
    """
    Immutable audit trail for every status change or update on a complaint.
    Never soft-deleted — permanent record.
    """

    import uuid as _uuid

    id = models.UUIDField(primary_key=True, default=_uuid.uuid4, editable=False)
    complaint = models.ForeignKey(
        Complaint, on_delete=models.CASCADE, related_name="audit_logs"
    )
    changed_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True
    )
    action = models.CharField(max_length=100)
    old_value = models.TextField(blank=True)
    new_value = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "complaint_audit_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["complaint", "created_at"]),
        ]

    def __str__(self):
        return f"Audit[{self.complaint.complaint_id}] {self.action} by {self.changed_by}"


class ComplaintAttachment(models.Model):
    """Private, persistent evidence files associated with a complaint (max two)."""

    import uuid as _uuid

    id = models.UUIDField(primary_key=True, default=_uuid.uuid4, editable=False)
    complaint = models.ForeignKey(Complaint, on_delete=models.CASCADE, related_name="attachments")
    file = models.ImageField(upload_to="complaints/%Y/%m/", validators=[validate_image_file])
    mime_type = models.CharField(max_length=100)
    file_size = models.PositiveBigIntegerField()
    file_hash = models.CharField(max_length=64)
    captured_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "complaint_attachments"
        ordering = ["created_at", "id"]


class ComplaintUpvote(models.Model):
    """Track per-user upvotes on complaints (one per user per complaint)."""

    id = models.UUIDField(primary_key=True, default=__import__("uuid").uuid4, editable=False)
    complaint = models.ForeignKey(
        Complaint, on_delete=models.CASCADE, related_name="upvote_records"
    )
    user = models.ForeignKey("users.User", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "complaint_upvotes"
        unique_together = [("complaint", "user")]
