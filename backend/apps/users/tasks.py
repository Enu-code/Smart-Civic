"""Users app Celery tasks."""
import logging
from celery import shared_task
from .services import OTPService

logger = logging.getLogger("smartsphere")


@shared_task(name="apps.users.tasks.cleanup_expired_otps", bind=True, max_retries=3)
def cleanup_expired_otps(self):
    """Periodic task: delete expired OTPs from the database."""
    try:
        deleted_count = OTPService.cleanup_expired()
        logger.info("OTP cleanup: removed %d records", deleted_count)
        return {"deleted": deleted_count}
    except Exception as exc:
        logger.error("OTP cleanup failed: %s", exc)
        raise self.retry(exc=exc, countdown=60)
