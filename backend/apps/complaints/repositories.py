"""
Complaints app — Repository layer.
All ORM queries isolated here — no raw SQL.
"""
from django.db import models
from django.db.models import (
    Avg, Count, F, Q, ExpressionWrapper, DurationField, FloatField
)
from django.utils import timezone
from datetime import timedelta

from .models import Complaint, ComplaintStatus, ComplaintCategory


class ComplaintRepository:
    """Encapsulates all ORM queries for complaints."""

    @staticmethod
    def get_by_id(complaint_id: str) -> Complaint:
        """Fetch single complaint with all related data pre-loaded."""
        return (
            Complaint.objects.select_related(
                "submitted_by", "submitted_by__profile",
                "department", "assigned_to", "duplicate_of",
                "assigned_worker", "assigned_worker__worker_profile",
            )
            .prefetch_related("audit_logs", "audit_logs__changed_by")
            .prefetch_related("attachments")
            .get(id=complaint_id, is_deleted=False)
        )

    @staticmethod
    def get_by_complaint_id(complaint_id: str) -> Complaint:
        return (
            Complaint.objects.select_related("submitted_by", "department").prefetch_related("attachments")
            .get(complaint_id=complaint_id, is_deleted=False)
        )

    @staticmethod
    def get_list_queryset(filters: dict = None):
        """Build filtered queryset for complaint list. Used by ViewSet."""
        qs = (
            Complaint.objects.select_related(
                "submitted_by", "department", "assigned_worker", "assigned_worker__worker_profile"
            ).prefetch_related("attachments")
            .filter(is_deleted=False)
        )
        if not filters:
            return qs

        if filters.get("status"):
            qs = qs.filter(status=filters["status"])
        if filters.get("category"):
            qs = qs.filter(category=filters["category"])
        if filters.get("severity"):
            qs = qs.filter(severity=filters["severity"])
        if filters.get("city"):
            qs = qs.filter(city__icontains=filters["city"])
        if filters.get("department"):
            qs = qs.filter(department__id=filters["department"])
        if filters.get("submitted_by"):
            qs = qs.filter(submitted_by__id=filters["submitted_by"])
        if filters.get("is_duplicate") is not None:
            qs = qs.filter(is_duplicate=filters["is_duplicate"])
        if filters.get("date_from"):
            qs = qs.filter(created_at__gte=filters["date_from"])
        if filters.get("date_to"):
            qs = qs.filter(created_at__lte=filters["date_to"])

        return qs

    @staticmethod
    def get_nearby_complaints(latitude: float, longitude: float, radius_degrees: float = 0.05):
        """
        Fetch complaints within an approximate bounding box.
        Uses ORM only — no PostGIS extension required.
        radius_degrees ≈ 5.5 km at equator.
        """
        return Complaint.objects.filter(
            is_deleted=False,
            latitude__isnull=False,
            longitude__isnull=False,
            latitude__range=(latitude - radius_degrees, latitude + radius_degrees),
            longitude__range=(longitude - radius_degrees, longitude + radius_degrees),
        ).select_related("department")

    @staticmethod
    def get_heatmap_data(city: str = None, days: int = 30):
        """
        Return complaint coordinates grouped for heatmap rendering.
        Each point: {latitude, longitude, count, severity_avg}
        """
        qs = Complaint.objects.filter(
            is_deleted=False,
            latitude__isnull=False,
            longitude__isnull=False,
            created_at__gte=timezone.now() - timedelta(days=days),
        )
        if city:
            qs = qs.filter(city__icontains=city)

        return qs.values("latitude", "longitude", "category", "severity").annotate(
            count=Count("id")
        ).order_by("-count")

    @staticmethod
    def get_top_hotspot_areas(city: str = None, limit: int = 10):
        """
        Return top complaint-dense areas aggregated by city+pincode.
        """
        qs = Complaint.objects.filter(is_deleted=False, pincode__gt="")
        if city:
            qs = qs.filter(city__icontains=city)

        return (
            qs.values("city", "pincode")
            .annotate(
                complaint_count=Count("id"),
                avg_severity=Avg("severity"),
                unresolved=Count(
                    "id",
                    filter=Q(status__in=[
                        ComplaintStatus.SUBMITTED,
                        ComplaintStatus.ASSIGNED,
                        ComplaintStatus.PROCESSING,
                        ComplaintStatus.PENDING_VERIFICATION,
                    ])
                ),
            )
            .order_by("-complaint_count")[:limit]
        )

    @staticmethod
    def get_status_summary():
        """Return count of complaints per status."""
        return (
            Complaint.objects.filter(is_deleted=False)
            .values("status")
            .annotate(count=Count("id"))
            .order_by("status")
        )

    @staticmethod
    def get_category_summary(days: int = 30):
        """Return count and avg severity per category for recent complaints."""
        return (
            Complaint.objects.filter(
                is_deleted=False,
                created_at__gte=timezone.now() - timedelta(days=days),
            )
            .values("category")
            .annotate(
                count=Count("id"),
                avg_severity=Avg("severity"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
            )
            .order_by("-count")
        )

    @staticmethod
    def get_pending_ai_categorization(limit: int = 50):
        """Complaints that need AI processing — no ai_category yet."""
        return Complaint.objects.filter(
            is_deleted=False,
            ai_category__isnull=True,
            created_at__gte=timezone.now() - timedelta(days=7),
        ).order_by("created_at")[:limit]

    @staticmethod
    def get_overdue_complaints(days_threshold: int = 7):
        """Complaints older than threshold that are still not resolved."""
        cutoff = timezone.now() - timedelta(days=days_threshold)
        return Complaint.objects.filter(
            is_deleted=False,
            created_at__lt=cutoff,
            status__in=[
                ComplaintStatus.SUBMITTED,
                ComplaintStatus.ASSIGNED,
                ComplaintStatus.PROCESSING,
                ComplaintStatus.PENDING_VERIFICATION,
            ],
        ).select_related("submitted_by", "department")

    @staticmethod
    def get_department_stats(department_id):
        """Per-department complaint aggregation."""
        return (
            Complaint.objects.filter(department__id=department_id, is_deleted=False)
            .aggregate(
                total=Count("id"),
                resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
                avg_resolution_hours=Avg("resolution_time_hours"),
                critical=Count("id", filter=Q(severity=4)),
            )
        )
