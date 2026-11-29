"""
Input validators for SmartSphere.
"""
import re
from django.core.exceptions import ValidationError


def validate_phone_number(value: str) -> str:
    """Validate Indian phone number format (+91XXXXXXXXXX or 10 digits)."""
    cleaned = re.sub(r"[\s\-\(\)]", "", value)
    pattern = re.compile(r"^(\+91)?[6-9]\d{9}$")
    if not pattern.match(cleaned):
        raise ValidationError(
            f"'{value}' is not a valid Indian phone number. "
            "Use format: +91XXXXXXXXXX or 10-digit number starting with 6-9."
        )
    return cleaned


def validate_coordinates(latitude: float, longitude: float):
    """Validate geographic coordinates."""
    if not (-90 <= latitude <= 90):
        raise ValidationError(f"Invalid latitude: {latitude}. Must be between -90 and 90.")
    if not (-180 <= longitude <= 180):
        raise ValidationError(f"Invalid longitude: {longitude}. Must be between -180 and 180.")


def validate_image_file(value):
    """Validate uploaded image file type and size (max 10 MB)."""
    allowed_extensions = [".jpg", ".jpeg", ".png", ".webp"]
    max_size_mb = 10

    import os
    ext = os.path.splitext(value.name)[1].lower()
    if ext not in allowed_extensions:
        raise ValidationError(
            f"Unsupported file extension '{ext}'. Allowed: {', '.join(allowed_extensions)}"
        )

    if value.size > max_size_mb * 1024 * 1024:
        raise ValidationError(f"Image file too large. Maximum size: {max_size_mb} MB.")


def validate_voice_audio(value):
    """Accept common browser recorder formats while enforcing a bounded upload."""
    import os
    allowed_extensions = {".webm", ".ogg", ".mp4", ".m4a", ".wav", ".mp3"}
    extension = os.path.splitext(value.name)[1].lower()
    if extension not in allowed_extensions:
        raise ValidationError("Unsupported voice recording format.")
    if value.size > 20 * 1024 * 1024:
        raise ValidationError("Voice recording is too large (maximum 20 MB).")


def validate_severity(value: int):
    """Validate complaint severity (1=Low, 2=Medium, 3=High, 4=Critical)."""
    if value not in (1, 2, 3, 4):
        raise ValidationError(f"Severity {value} is invalid. Must be 1 (Low), 2 (Medium), 3 (High), or 4 (Critical).")
