"""
AI Duplicate Detection — BYPASSED / ON HOLD.
All detection logic is skipped. Returns None (no duplicate found).
To re-enable: set DUPLICATE_DETECTION_ENABLED = True.
"""
import logging
from typing import Optional

logger = logging.getLogger("smartsphere")

# ─── FEATURE FLAG ─────────────────────────────────────────────────────────────
DUPLICATE_DETECTION_ENABLED = False  # Set True to re-enable


class DuplicateDetectionService:
    """Duplicate detection — currently BYPASSED."""

    @classmethod
    def find_duplicate(cls, complaint) -> Optional[dict]:
        """Returns None immediately — duplicate detection is on hold."""
        if not DUPLICATE_DETECTION_ENABLED:
            logger.debug(
                "Duplicate detection BYPASSED for complaint: %s",
                complaint.complaint_id,
            )
            return None
