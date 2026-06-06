"""
Celery application configuration for SmartSphere.
"""
import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

app = Celery("smartsphere")

# Load config from Django settings using CELERY_ namespace
app.config_from_object("django.conf:settings", namespace="CELERY")

# Auto-discover tasks from all installed apps
app.autodiscover_tasks()

# ─── Periodic Task Schedule ────────────────────────────────────────────────────
app.conf.beat_schedule = {
    # Sync AQI data every 30 minutes
    "sync-aqi-data": {
        "task": "apps.air_quality.tasks.sync_aqi_data",
        "schedule": crontab(minute="*/30"),
    },
    # Process pending complaint AI categorization every 5 minutes
    "process-complaint-ai": {
        "task": "apps.complaints.tasks.process_pending_ai_categorization",
        "schedule": crontab(minute="*/5"),
    },
    # Aggregate analytics every hour
    "aggregate-analytics": {
        "task": "apps.analytics.tasks.aggregate_hourly_analytics",
        "schedule": crontab(minute=0),
    },
    # Clean expired OTPs every hour
    "cleanup-expired-otps": {
        "task": "apps.users.tasks.cleanup_expired_otps",
        "schedule": crontab(minute=0),
    },
    # Send overdue complaint reminders daily at 9 AM
    "overdue-complaint-reminders": {
        "task": "apps.notifications.tasks.send_overdue_complaint_reminders",
        "schedule": crontab(hour=9, minute=0),
    },
}

app.conf.timezone = "Asia/Kolkata"


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    print(f"Request: {self.request!r}")
