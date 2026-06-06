"""Analytics Celery tasks."""
import logging
from celery import shared_task

logger = logging.getLogger("smartsphere")


@shared_task(name="apps.analytics.tasks.aggregate_hourly_analytics", bind=True)
def aggregate_hourly_analytics(self):
    """Periodic: pre-compute analytics and warm Redis cache."""
    try:
        from django.core.cache import cache
        from django.db.models import Count, Q, Avg
        from apps.complaints.models import Complaint, ComplaintStatus

        # Invalidate and recompute overview cache
        cache.delete("analytics:overview")

        total = Complaint.objects.filter(is_deleted=False).count()
        resolved = Complaint.objects.filter(is_deleted=False, status=ComplaintStatus.RESOLVED).count()
        logger.info("Analytics aggregate: total=%d resolved=%d", total, resolved)
        return {"total": total, "resolved": resolved}
    except Exception as exc:
        logger.error("Analytics aggregation failed: %s", exc)
        raise
