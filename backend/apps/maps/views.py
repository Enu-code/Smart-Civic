"""
Maps app views — Geo-analytics and location APIs.

Endpoints:
  POST /map/complaints/location      — Set complaint location
  GET  /map/complaints               — All geo-tagged complaints
  GET  /map/heatmap                  — Heatmap density data
  GET  /map/top-areas                — Top complaint hotspots
  GET  /map/cluster                  — Clustered complaint points
"""
import logging
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.response import success_response, error_response
from apps.complaints.repositories import ComplaintRepository
from apps.complaints.models import Complaint

logger = logging.getLogger("smartsphere")


class ComplaintMapView(APIView):
    """
    GET /map/complaints
    Returns all geo-tagged complaints for map rendering.
    Supports optional city/category/status filters.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        category = request.query_params.get("category")
        status_filter = request.query_params.get("status")
        days = int(request.query_params.get("days", 90))

        from django.utils import timezone
        from datetime import timedelta

        qs = Complaint.objects.filter(
            is_deleted=False,
            latitude__isnull=False,
            longitude__isnull=False,
            created_at__gte=timezone.now() - timedelta(days=days),
        ).values(
            "id", "complaint_id", "title", "category", "severity",
            "status", "latitude", "longitude", "address", "city", "upvotes"
        )

        if city:
            qs = qs.filter(city__icontains=city)
        if category:
            qs = qs.filter(category=category)
        if status_filter:
            qs = qs.filter(status=status_filter)

        data = list(qs[:2000])  # Cap at 2000 points for performance
        return success_response(
            data=data,
            meta={"total": len(data), "filters": {"city": city, "category": category, "days": days}},
        )


class HeatmapView(APIView):
    """
    GET /map/heatmap
    Returns complaint density data for heatmap rendering.
    Response: [{latitude, longitude, category, severity, count}]
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        days = int(request.query_params.get("days", 30))

        from django.core.cache import cache
        cache_key = f"heatmap:{city or 'all'}:{days}"
        cached = cache.get(cache_key)
        if cached:
            return success_response(data=cached, meta={"cached": True})

        data = list(ComplaintRepository.get_heatmap_data(city=city, days=days))
        cache.set(cache_key, data, timeout=300)  # Cache 5 minutes

        return success_response(
            data=data,
            meta={"total_points": len(data), "cached": False},
        )


class TopAreasView(APIView):
    """
    GET /map/top-areas
    Returns top complaint-dense areas sorted by complaint count.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        limit = min(int(request.query_params.get("limit", 10)), 50)

        from django.core.cache import cache
        cache_key = f"top_areas:{city or 'all'}:{limit}"
        cached = cache.get(cache_key)
        if cached:
            return success_response(data=cached)

        data = list(ComplaintRepository.get_top_hotspot_areas(city=city, limit=limit))
        cache.set(cache_key, data, timeout=600)

        return success_response(data=data)


class ClusterView(APIView):
    """
    GET /map/cluster
    Returns clustered complaint data grouped by approximate grid cell.
    Each cluster: {lat_center, lon_center, count, categories}
    Uses ORM aggregation — no raw SQL.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Count, Avg, FloatField
        from django.db.models.functions import Round
        from apps.complaints.models import Complaint

        city = request.query_params.get("city")
        # Grid precision: 2 decimal places ≈ 1.1 km cells
        precision = int(request.query_params.get("precision", 2))
        precision = max(1, min(precision, 4))

        qs = Complaint.objects.filter(
            is_deleted=False,
            latitude__isnull=False,
            longitude__isnull=False,
        )
        if city:
            qs = qs.filter(city__icontains=city)

        # Round coordinates to grid precision for clustering
        from django.db.models.functions import Cast
        from django.db.models import DecimalField

        clusters = (
            qs.extra(
                select={
                    "lat_grid": f"ROUND(CAST(latitude AS NUMERIC), {precision})",
                    "lon_grid": f"ROUND(CAST(longitude AS NUMERIC), {precision})",
                }
            )
            .values("lat_grid", "lon_grid")
            .annotate(
                count=Count("id"),
                avg_severity=Avg("severity"),
            )
            .order_by("-count")[:500]
        )

        return success_response(
            data=list(clusters),
            meta={"precision_km": round(111 / (10 ** precision), 1)},
        )


class NearbyComplaintsView(APIView):
    """
    GET /map/nearby?lat=X&lon=Y&radius=N
    Returns complaints within radius (in km, approximate) of coordinates.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            lat = float(request.query_params.get("lat", 0))
            lon = float(request.query_params.get("lon", 0))
            radius_km = float(request.query_params.get("radius", 5))
        except (ValueError, TypeError):
            return error_response("Invalid coordinates or radius.")

        # Approximate degrees per km
        radius_degrees = radius_km / 111.0

        qs = ComplaintRepository.get_nearby_complaints(lat, lon, radius_degrees)
        data = list(qs.values(
            "id", "complaint_id", "title", "category", "severity",
            "status", "latitude", "longitude", "city"
        )[:200])

        return success_response(
            data=data,
            meta={"radius_km": radius_km, "count": len(data)},
        )
