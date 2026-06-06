"""Air Quality Celery tasks."""
import logging
from celery import shared_task

logger = logging.getLogger("smartsphere")


@shared_task(name="apps.air_quality.tasks.sync_aqi_data", bind=True, max_retries=3)
def sync_aqi_data(self):
    """Periodic: sync AQI data for all monitored cities."""
    try:
        from apps.air_quality.services import AQIService
        result = AQIService.sync_all_cities()
        logger.info("AQI sync complete: %s", result)
        return result
    except Exception as exc:
        logger.error("AQI sync failed: %s", exc)
        raise self.retry(exc=exc, countdown=120)


@shared_task(name="apps.air_quality.tasks.sync_aqi_for_city", bind=True, max_retries=3)
def sync_aqi_for_city(self, city_id: str):
    """On-demand: sync AQI for a single city."""
    try:
        from apps.air_quality.models import MonitoredCity
        from apps.air_quality.services import AQIService
        city = MonitoredCity.objects.get(id=city_id, is_active=True)
        record = AQIService.sync_city(city)
        return {"city": city.city, "aqi": record.aqi}
    except Exception as exc:
        logger.error("City AQI sync failed: %s", exc)
        raise self.retry(exc=exc, countdown=60)
