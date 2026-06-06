"""Notifications app Celery tasks."""
import logging
from celery import shared_task

logger = logging.getLogger("smartsphere")


@shared_task(name="apps.notifications.tasks.send_otp_email", bind=True)
def send_otp_email(self, user_id: str, otp: str, purpose: str, validity_seconds: int):
    """Async task to send OTP email."""
    try:
        from apps.users.models import User
        from apps.notifications.services import NotificationService

        user = User.objects.get(id=user_id)
        subject = "SmartSphere: Your OTP Code"
        minutes = validity_seconds // 60
        message = f"Your OTP for {purpose} is: {otp}\nThis code is valid for {minutes} minutes. Do not share it with anyone."

        NotificationService.send_email(user.email, subject, message)
        logger.info("OTP email sent to %s for %s", user.email, purpose)
    except Exception as exc:
        logger.error("Failed to send OTP email: %s", exc)


@shared_task(name="apps.notifications.tasks.send_complaint_status_notification", bind=True)
def send_complaint_status_notification(self, complaint_uuid: str, old_status: str, new_status: str):
    """Async task to notify user of status change."""
    try:
        from apps.complaints.models import Complaint
        from apps.notifications.services import NotificationService

        complaint = Complaint.objects.select_related("submitted_by").get(id=complaint_uuid)
        user = complaint.submitted_by

        if user:
            NotificationService.notify_status_change(
                complaint_id=complaint.complaint_id,
                title=complaint.title,
                old_status=old_status,
                new_status=new_status,
                user=user,
            )
            logger.info("Status notification sent to %s for %s", user.email, complaint.complaint_id)
    except Exception as exc:
        logger.error("Failed to send status notification: %s", exc)


@shared_task(name="apps.notifications.tasks.send_overdue_complaint_reminders", bind=True)
def send_overdue_complaint_reminders(self):
    """Periodic task to notify authorities of overdue complaints."""
    try:
        from apps.complaints.repositories import ComplaintRepository
        from apps.users.models import User, UserRole
        from apps.notifications.services import NotificationService

        overdue = ComplaintRepository.get_overdue_complaints(days_threshold=7)
        if not overdue.exists():
            return {"reminders_sent": 0}

        authorities = User.objects.filter(role__in=[UserRole.AUTHORITY, UserRole.SUPER_ADMIN], is_active=True)
        emails = [a.email for a in authorities]
        count = overdue.count()

        subject = f"SmartSphere: {count} Overdue Complaints Require Attention"
        message = f"There are {count} complaints that have been open for more than 7 days. Please review the dashboard."

        for email in emails:
            NotificationService.send_email(email, subject, message)

        logger.info("Overdue reminders sent to %d authorities", len(emails))
        return {"reminders_sent": len(emails), "overdue_count": count}
    except Exception as exc:
        logger.error("Failed to send overdue reminders: %s", exc)
