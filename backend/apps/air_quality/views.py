"""
Air Quality app views.

Endpoints:
  GET /aqi/current    — Latest AQI per monitored city
  GET /aqi/history    — Historical readings for a city
  GET /aqi/trends     — Trend analytics (avg by hour/day)
  GET /aqi/cities     — List monitored cities
"""
import logging
from django.core.cache import cache
from django.db.models import Avg, Max, Min
from django.utils import timezone
from datetime import timedelta
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.response import success_response, error_response
from .models import AirQuality, MonitoredCity
from .serializers import AirQualitySerializer, MonitoredCitySerializer

logger = logging.getLogger("smartsphere")

CACHE_TTL = 300  # 5 minutes


class CurrentAQIView(APIView):
    """
    GET /aqi/current
    Returns the most recent AQI reading for each monitored city.
    Results are Redis-cached for 5 minutes.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        cache_key = f"aqi:current:{city or 'all'}"
        cached = cache.get(cache_key)
        if cached:
            return success_response(data=cached, meta={"cached": True})

        cities = MonitoredCity.objects.filter(is_active=True)
        if city:
            cities = cities.filter(city__icontains=city)

        result = []
        for mc in cities:
            latest = (
                AirQuality.objects.filter(city=mc.city)
                .order_by("-timestamp")
                .first()
            )
            if latest:
                result.append(AirQualitySerializer(latest).data)

        cache.set(cache_key, result, timeout=CACHE_TTL)
        return success_response(data=result, meta={"cached": False, "count": len(result)})


class AQIHistoryView(APIView):
    """
    GET /aqi/history?city=X&days=7
    Returns historical AQI readings for a city.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        if not city:
            return error_response("'city' query parameter is required.")

        days = min(int(request.query_params.get("days", 7)), 90)
        since = timezone.now() - timedelta(days=days)

        qs = (
            AirQuality.objects.filter(city__icontains=city, timestamp__gte=since)
            .order_by("-timestamp")
        )
        data = AirQualitySerializer(qs[:500], many=True).data
        return success_response(
            data=data,
            meta={"city": city, "days": days, "count": len(data)},
        )


class AQITrendsView(APIView):
    """
    GET /aqi/trends?city=X&days=30
    Returns aggregated hourly AQI trend data for charting.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        city = request.query_params.get("city")
        if not city:
            return error_response("'city' query parameter is required.")

        days = min(int(request.query_params.get("days", 30)), 90)
        since = timezone.now() - timedelta(days=days)

        cache_key = f"aqi:trends:{city}:{days}"
        cached = cache.get(cache_key)
        if cached:
            return success_response(data=cached)

        # Aggregate by day using ORM
        from django.db.models.functions import TruncDate
        trend = (
            AirQuality.objects.filter(city__icontains=city, timestamp__gte=since)
            .annotate(date=TruncDate("timestamp"))
            .values("date")
            .annotate(
                avg_aqi=Avg("aqi"),
                max_aqi=Max("aqi"),
                min_aqi=Min("aqi"),
                avg_pm25=Avg("pm25"),
                avg_pm10=Avg("pm10"),
            )
            .order_by("date")
        )

        data = list(trend)
        cache.set(cache_key, data, timeout=3600)  # Cache 1 hour

        return success_response(
            data=data,
            meta={"city": city, "days": days},
        )


class MonitoredCitiesView(APIView):
    """
    GET /aqi/cities — List all monitored cities.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cities = MonitoredCity.objects.filter(is_active=True).order_by("city")
        return success_response(data=MonitoredCitySerializer(cities, many=True).data)
