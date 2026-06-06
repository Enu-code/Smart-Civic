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
