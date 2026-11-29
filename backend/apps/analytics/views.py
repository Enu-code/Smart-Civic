"""
Analytics app — Dashboard metrics and aggregation views.

Endpoints:
  GET /analytics/overview         — Platform-wide summary
  GET /analytics/heatmap          — Complaint density over time
  GET /analytics/resolution-rate  — Resolution time + rate metrics
  GET /analytics/department        — Per-department stats
"""
import logging
from django.core.cache import cache
from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth
from django.utils import timezone
from datetime import timedelta
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.permissions import IsAuthority, IsModerator
from utils.response import success_response
from apps.complaints.models import Complaint, ComplaintStatus
from apps.departments.models import Department

logger = logging.getLogger("smartsphere")


class AnalyticsOverviewView(APIView):
    """
    GET /analytics/overview
    Returns platform-wide metrics: counts, rates, top performers.
    Cached for 10 minutes.
    """
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        cache_key = "analytics:overview"
        cached = cache.get(cache_key)
        if cached:
            return success_response(data=cached, meta={"cached": True})

        total = Complaint.objects.filter(is_deleted=False).count()
        resolved = Complaint.objects.filter(
            is_deleted=False, status=ComplaintStatus.RESOLVED
        ).count()
        unresolved = Complaint.objects.filter(
            is_deleted=False,
            status__in=[
                ComplaintStatus.SUBMITTED, ComplaintStatus.ASSIGNED,
                ComplaintStatus.PROCESSING, ComplaintStatus.PENDING_VERIFICATION,
            ]
        ).count()

        resolution_rate = round((resolved / total * 100), 2) if total else 0.0

        avg_resolution = Complaint.objects.filter(
            is_deleted=False,
            status=ComplaintStatus.RESOLVED,
            resolution_time_hours__isnull=False,
        ).aggregate(avg=Avg("resolution_time_hours"))["avg"] or 0.0

        # Category breakdown
        by_category = list(
            Complaint.objects.filter(is_deleted=False)
            .values("category")
            .annotate(count=Count("id"), resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)))
            .order_by("-count")
        )

        # Status breakdown
        by_status = list(
            Complaint.objects.filter(is_deleted=False)
            .values("status")
            .annotate(count=Count("id"))
        )

        # Recent 30-day trend
        since = timezone.now() - timedelta(days=30)
        daily_trend = list(
            Complaint.objects.filter(is_deleted=False, created_at__gte=since)
            .annotate(date=TruncDate("created_at"))
            .values("date")
            .annotate(count=Count("id"), resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)))
            .order_by("date")
        )

        # Top departments
        top_departments = list(
            Complaint.objects.filter(is_deleted=False, department__isnull=False)
            .values("department__name", "department__id")
            .annotate(
                total=Count("id"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
            )
            .order_by("-total")[:5]
        )

        data = {
            "summary": {
                "total_complaints": total,
                "resolved": resolved,
                "unresolved": unresolved,
                "resolution_rate_pct": resolution_rate,
                "avg_resolution_hours": round(avg_resolution, 2),
            },
            "by_category": by_category,
            "by_status": by_status,
            "daily_trend": daily_trend,
            "top_departments": top_departments,
        }

        cache.set(cache_key, data, timeout=600)
        return success_response(data=data)


class AnalyticsHeatmapView(APIView):
    """
    GET /analytics/heatmap?days=30
    Returns complaint counts aggregated by city for choropleth rendering.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        days = min(int(request.query_params.get("days", 30)), 365)
        since = timezone.now() - timedelta(days=days)

        data = list(
            Complaint.objects.filter(is_deleted=False, created_at__gte=since, city__gt="")
            .values("city")
            .annotate(
                count=Count("id"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
                avg_severity=Avg("severity"),
                critical=Count("id", filter=Q(severity=4)),
            )
            .order_by("-count")[:100]
        )
        return success_response(data=data, meta={"days": days})


class ResolutionRateView(APIView):
    """
    GET /analytics/resolution-rate?days=30
    Returns resolution metrics: overall rate, time to resolve, trends.
    """
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        days = min(int(request.query_params.get("days", 30)), 365)
        since = timezone.now() - timedelta(days=days)

        # Monthly resolution rate
        monthly = list(
            Complaint.objects.filter(is_deleted=False, created_at__gte=since)
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(
                total=Count("id"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
                avg_hours=Avg("resolution_time_hours"),
            )
            .order_by("month")
        )

        # By severity
        by_severity = list(
            Complaint.objects.filter(
                is_deleted=False, status=ComplaintStatus.RESOLVED,
                resolution_time_hours__isnull=False
            )
            .values("severity")
            .annotate(
                count=Count("id"),
                avg_hours=Avg("resolution_time_hours"),
            )
            .order_by("severity")
        )

        return success_response(
            data={"monthly": monthly, "by_severity": by_severity},
            meta={"days": days},
        )


class DepartmentAnalyticsView(APIView):
    """
    GET /analytics/department?id=UUID
    Returns detailed per-department complaint analytics.
    """
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        dept_id = request.query_params.get("id")

        qs = Complaint.objects.filter(is_deleted=False, department__isnull=False)
        if dept_id:
            qs = qs.filter(department__id=dept_id)

        stats = list(
            qs.values(
                "department__id",
                "department__name",
                "department__code",
            )
            .annotate(
                total=Count("id"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
                pending=Count("id", filter=Q(
                    status__in=[
                        ComplaintStatus.SUBMITTED, ComplaintStatus.ASSIGNED,
                        ComplaintStatus.PROCESSING, ComplaintStatus.PENDING_VERIFICATION,
                    ]
                )),
                avg_resolution_hours=Avg("resolution_time_hours"),
                critical=Count("id", filter=Q(severity=4)),
            )
            .order_by("-total")
        )

        return success_response(data=stats)
