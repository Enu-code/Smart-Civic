"""
AWS S3 storage backends for SmartSphere.
Separates static files and media files into different S3 locations.
"""
from storages.backends.s3boto3 import S3Boto3Storage


class StaticStorage(S3Boto3Storage):
    """Storage for static files (CSS, JS, images)."""

    location = "static"
    default_acl = "public-read"
    querystring_auth = False
    file_overwrite = True


class MediaStorage(S3Boto3Storage):
    """
    Storage for user-uploaded media files (complaint images, etc.).
    Private ACL + signed URLs for secure access.
    """

    location = "media"
    default_acl = "private"
    querystring_auth = True
    file_overwrite = False
    custom_domain = None  # Use signed S3 URLs directly
