"""
Production settings for SmartSphere.
"""
import os
from .base import *  # noqa: F401, F403

DEBUG = False

# ─── Security ──────────────────────────────────────────────────────────────────
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

# ─── Storage (AWS S3) ──────────────────────────────────────────────────────────
DEFAULT_FILE_STORAGE = "storage.backends.MediaStorage"
STATICFILES_STORAGE = "storage.backends.StaticStorage"

# ─── Database Connection Pooling ───────────────────────────────────────────────
DATABASES["default"]["CONN_MAX_AGE"] = 600  # noqa: F405

# ─── Caching ───────────────────────────────────────────────────────────────────
CACHE_MIDDLEWARE_SECONDS = 600

# ─── Logging ───────────────────────────────────────────────────────────────────
LOGGING["handlers"]["file"]["level"] = "WARNING"  # noqa: F405
LOGGING["loggers"]["smartsphere"]["level"] = "WARNING"  # noqa: F405
