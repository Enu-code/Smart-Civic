"""
Notifications app models.
In-app notifications for users.
"""
import uuid
from django.db import models
from utils.models import TimeStampedModel


class Notification(TimeStampedModel):
    """
    In-app notification for a user.
    """

    class NotificationType(models.TextChoices):
        COMPLAINT_STATUS = "COMPLAINT_STATUS", "Complaint Status Changed"
        COMPLAINT_ASSIGNED = "COMPLAINT_ASSIGNED", "Complaint Assigned"
        SYSTEM_ALERT = "SYSTEM_ALERT", "System Alert"
        OTP = "OTP", "OTP Generated"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("users.User", on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField()
    notification_type = models.CharField(max_length=30, choices=NotificationType.choices)
    is_read = models.BooleanField(default=False, db_index=True)
    reference_id = models.CharField(max_length=100, blank=True, help_text="ID of related entity (e.g. Complaint ID)")

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "is_read"]),
        ]

    def __str__(self):
        return f"[{self.notification_type}] {self.title} to {self.user.email}"


class CitizenNotification(TimeStampedModel):
    """
    Notification addressed to the reporting citizen when their issue is
    verified and marked Done by an administrator.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    citizen = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="citizen_notifications"
    )
    complaint = models.ForeignKey(
        "complaints.Complaint",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="citizen_notifications",
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)

    class Meta:
        db_table = "citizen_notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["citizen", "is_read"]),
        ]

    def __str__(self):
        return f"[Done] {self.title} to {self.citizen.email}"
