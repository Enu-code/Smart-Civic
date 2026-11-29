"""
Development settings for SmartSphere.
"""
from .base import *  # noqa: F401, F403

DEBUG = True

# Use console email backend in development
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

# Use local filesystem for media in development
DEFAULT_FILE_STORAGE = "django.core.files.storage.FileSystemStorage"

# Looser throttle rates for development
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {  # noqa: F405
    "anon": "1000/hour",
    "user": "10000/hour",
}

# Django Debug Toolbar (optional — install separately)
INTERNAL_IPS = ["127.0.0.1"]

# Disable axes in development
AXES_ENABLED = False

# Local-memory cache so development does not block on an unavailable Redis.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "civicsense-dev",
    }
}
SESSION_ENGINE = "django.contrib.sessions.backends.cached_db"

# Redis/Celery is optional in development. When the broker is not running,
# fail fast (1s, no retries) instead of blocking requests for 60+ seconds;
# dispatch itself runs on a daemon thread (utils.background.dispatch_task).
CELERY_BROKER_CONNECTION_RETRY = False
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = False
CELERY_BROKER_TRANSPORT_OPTIONS = {"socket_connect_timeout": 1, "socket_timeout": 1, "max_retries": 0}
CELERY_RESULT_BACKEND_TRANSPORT_OPTIONS = {
    "socket_connect_timeout": 1,
    "socket_timeout": 1,
    "retry_policy": {"max_retries": 0, "interval_start": 0, "interval_step": 0, "interval_max": 0},
}
CELERY_TASK_PUBLISH_RETRY_POLICY = {"max_retries": 0, "interval_start": 0, "interval_step": 0, "interval_max": 0}
