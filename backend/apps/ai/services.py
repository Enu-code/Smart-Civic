"""
AI Services — BYPASSED / ON HOLD.
All methods return safe no-op defaults.
To re-enable: replace the bypass flags and restore logic.
"""
import logging

logger = logging.getLogger("smartsphere")

# ─── FEATURE FLAG ─────────────────────────────────────────────────────────────
AI_ENABLED = False  # Set True to re-enable AI categorization


class TextAnalysisService:
    """Text analysis service — currently BYPASSED."""

    @classmethod
    def categorize_complaint(cls, title: str, description: str) -> dict:
        """Returns a neutral bypass result. No AI processing performed."""
        if not AI_ENABLED:
            logger.debug("AI categorization BYPASSED for: '%s'", title[:50])
            return {
                "category": None,
                "confidence": 0.0,
                "summary": "",
                "keywords": [],
                "bypassed": True,
            }

    @classmethod
    def predict_severity(cls, title: str, description: str, category: str) -> int:
        """Returns default severity. No AI processing performed."""
        if not AI_ENABLED:
            return 2  # Default: Medium


class ImageAnalysisService:
    """Image analysis service — currently BYPASSED."""

    @classmethod
    def analyze_image(cls, image_path: str) -> dict:
        if not AI_ENABLED:
            logger.debug("Image analysis BYPASSED for: %s", image_path)
            return {
                "detected_objects": [],
                "waste_detected": False,
                "severity_estimate": 2,
                "confidence": 0.0,
                "bypassed": True,
            }

    @classmethod
    def detect_waste(cls, image_path: str) -> dict:
        if not AI_ENABLED:
            return {"waste_detected": False, "waste_type": None, "coverage_percentage": 0.0, "bypassed": True}
