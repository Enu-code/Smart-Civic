"""
Notifications app — Service layer.
Handles sending emails and creating in-app notifications.
"""
import logging
from django.core.mail import send_mail
from django.conf import settings

from apps.users.models import User
from .models import Notification

logger = logging.getLogger("smartsphere")


class NotificationService:
    """Service to dispatch notifications (email and in-app)."""

    @classmethod
    def send_email(cls, to_email: str, subject: str, message: str) -> bool:
        """Send an email using Django's email backend."""
        try:
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[to_email],
                fail_silently=False,
            )
            return True
        except Exception as e:
            logger.error("Failed to send email to %s: %s", to_email, e)
            return False

    @classmethod
    def create_in_app(
        cls, user: User, title: str, message: str,
        notification_type: str, reference_id: str = ""
    ) -> Notification:
        """Create an in-app notification for a user."""
        return Notification.objects.create(
            user=user,
            title=title,
            message=message,
            notification_type=notification_type,
            reference_id=reference_id,
        )

    @classmethod
    def notify_status_change(cls, complaint_id: str, title: str, old_status: str, new_status: str, user: User):
        """Notify citizen of complaint status change."""
        subject = f"SmartSphere: Update on your complaint {complaint_id}"
        message = f"Your complaint '{title}' has moved from {old_status} to {new_status}."

        # In-app
        cls.create_in_app(
            user=user,
            title=subject,
            message=message,
            notification_type=Notification.NotificationType.COMPLAINT_STATUS,
            reference_id=complaint_id,
        )

        # Email
        cls.send_email(user.email, subject, message)
