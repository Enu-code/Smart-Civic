"""
Air Quality service layer.
Fetches AQI data from OpenWeatherMap and persists to database.
"""
import logging
import requests
from django.conf import settings
from django.utils import timezone

from .models import AirQuality, MonitoredCity

logger = logging.getLogger("smartsphere")


class AQIService:
    """Fetches and stores AQI data from OpenWeatherMap Air Pollution API."""

    BASE_URL = settings.AQI_API_BASE_URL

    @classmethod
    def fetch_aqi(cls, latitude: float, longitude: float) -> dict:
        """
        Fetch AQI data from OpenWeatherMap for given coordinates.
        Returns parsed AQI data dict or raises on error.
        """
        params = {
            "lat": latitude,
            "lon": longitude,
            "appid": settings.AQI_API_KEY,
        }

        try:
            response = requests.get(cls.BASE_URL, params=params, timeout=10)
            response.raise_for_status()
            raw = response.json()
        except requests.RequestException as e:
            logger.error("AQI API request failed for (%s, %s): %s", latitude, longitude, e)
            raise

        components = raw["list"][0]["components"]
        aqi_index = raw["list"][0]["main"]["aqi"]

        # OpenWeatherMap uses 1-5 index; convert to 0-500 scale
        aqi_map = {1: 25, 2: 75, 3: 150, 4: 250, 5: 400}
        aqi_value = aqi_map.get(aqi_index, 0)

        return {
            "aqi": aqi_value,
            "pm25": components.get("pm2_5"),
            "pm10": components.get("pm10"),
            "co": components.get("co"),
            "no2": components.get("no2"),
            "so2": components.get("so2"),
            "ozone": components.get("o3"),
            "nh3": components.get("nh3"),
            "timestamp": timezone.now(),
        }

    @classmethod
    def sync_city(cls, city: MonitoredCity) -> AirQuality:
        """Fetch AQI for a monitored city and persist to DB."""
        data = cls.fetch_aqi(float(city.latitude), float(city.longitude))

        record = AirQuality.objects.create(
            city=city.city,
            state=city.state,
            country=city.country,
            latitude=city.latitude,
            longitude=city.longitude,
            **data,
        )

        city.last_synced_at = timezone.now()
        city.save(update_fields=["last_synced_at"])

        logger.info("AQI synced for %s: AQI=%s", city.city, record.aqi)
        return record

    @classmethod
    def sync_all_cities(cls) -> dict:
        """Sync AQI for all active monitored cities."""
        cities = MonitoredCity.objects.filter(is_active=True)
        success, failed = 0, 0

        for city in cities:
            try:
                cls.sync_city(city)
                success += 1
            except Exception as e:
                logger.error("AQI sync failed for %s: %s", city.city, e)
                failed += 1

        return {"synced": success, "failed": failed, "total": cities.count()}
