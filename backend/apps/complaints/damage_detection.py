"""Road-damage detection via the Roboflow serverless workflow.

Calls the sayantika-das road-damage-detection workflow and normalizes whatever
prediction structure it returns into one consistent dict stored on Complaint.
Detection is best-effort: any network/API failure returns None so report
submission is never blocked.
"""
import base64
import logging

import requests
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger("smartsphere")

ROBOFLOW_API_URL = "https://serverless.roboflow.com"
ROAD_DAMAGE_KEYWORDS = ("pothole", "crack", "damage", "rut", "depression", "road")


def _collect_predictions(node, found: list) -> None:
    """Recursively collect prediction dicts from any workflow output shape."""
    if isinstance(node, dict):
        predictions = node.get("predictions")
        if isinstance(predictions, list):
            for item in predictions:
                if isinstance(item, dict) and any(key in item for key in ("class", "class_name", "label")):
                    found.append(item)
        for value in node.values():
            _collect_predictions(value, found)
    elif isinstance(node, list):
        for item in node:
            _collect_predictions(item, found)


def normalize_detection(payload) -> dict:
    found: list = []
    _collect_predictions(payload, found)
    detections = []
    for item in found:
        label = str(item.get("class") or item.get("class_name") or item.get("label") or "Damage").strip()
        try:
            confidence = round(float(item.get("confidence", 0)), 4)
        except (TypeError, ValueError):
            confidence = 0.0
        detections.append({"label": label.title(), "confidence": confidence})
    detections.sort(key=lambda entry: entry["confidence"], reverse=True)

    road_hits = [entry for entry in detections if any(word in entry["label"].lower() for word in ROAD_DAMAGE_KEYWORDS)]
    detected = bool(road_hits)
    primary = road_hits[0]["label"] if detected else ""
    if detected:
        summary = f"{primary} detected ({round(road_hits[0]['confidence'] * 100)}% confidence)"
    else:
        summary = "No road damage detected"
    return {
        "detected": detected,
        "primary_label": primary,
        "detections": detections,
        "summary": summary,
        "checked_at": timezone.now().isoformat(),
    }


def detect_road_damage(image_bytes: bytes):
    """Run the workflow on raw image bytes; returns the normalized dict or None."""
    api_key = getattr(settings, "ROBOFLOW_API_KEY", "")
    if not api_key:
        logger.warning("ROBOFLOW_API_KEY is not configured; skipping road-damage detection")
        return None
    workspace = getattr(settings, "ROBOFLOW_WORKSPACE", "") or "sayantika-das"
    workflow_id = getattr(settings, "ROBOFLOW_WORKFLOW_ID", "") or (
        "road-damage-detection-hsigz-2-rfdetr-small-t1-vroad-damage-detection-hsigz-2-rfdetr-small-t1-logic"
    )
    url = f"{ROBOFLOW_API_URL}/{workspace}/workflows/{workflow_id}"
    payload = {
        "api_key": api_key,
        "inputs": {"image": {"type": "base64", "value": base64.b64encode(image_bytes).decode()}},
        "use_cache": True,
    }
    try:
        response = requests.post(url, json=payload, timeout=25)
        response.raise_for_status()
        return normalize_detection(response.json())
    except Exception:
        logger.warning("Roboflow road-damage detection unavailable", exc_info=True)
        return None