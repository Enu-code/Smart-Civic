"""
Air Quality app models.
Stores AQI readings for cities with full pollutant breakdown.
"""
import uuid
from django.db import models
from utils.models import TimeStampedModel


class AirQuality(TimeStampedModel):
    """
    Air Quality Index reading for a geographic point.
    Populated via scheduled sync from external AQI API (OpenWeatherMap).
    """

    class AQICategory(models.TextChoices):
        GOOD = "GOOD", "Good (0-50)"
        SATISFACTORY = "SATISFACTORY", "Satisfactory (51-100)"
        MODERATE = "MODERATE", "Moderate (101-200)"
        POOR = "POOR", "Poor (201-300)"
        VERY_POOR = "VERY_POOR", "Very Poor (301-400)"
        SEVERE = "SEVERE", "Severe (401-500)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    city = models.CharField(max_length=100, db_index=True)
    state = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, default="India")
    latitude = models.DecimalField(max_digits=10, decimal_places=7)
    longitude = models.DecimalField(max_digits=10, decimal_places=7)

    # AQI
    aqi = models.FloatField(help_text="Air Quality Index (0-500)")
    aqi_category = models.CharField(
        max_length=15,
        choices=AQICategory.choices,
        blank=True,
    )

    # Pollutants (µg/m³)
    pm25 = models.FloatField(null=True, blank=True, help_text="PM2.5 µg/m³")
    pm10 = models.FloatField(null=True, blank=True, help_text="PM10 µg/m³")
    co = models.FloatField(null=True, blank=True, help_text="CO µg/m³")
    no2 = models.FloatField(null=True, blank=True, help_text="NO₂ µg/m³")
    so2 = models.FloatField(null=True, blank=True, help_text="SO₂ µg/m³")
    ozone = models.FloatField(null=True, blank=True, help_text="O₃ µg/m³")
    nh3 = models.FloatField(null=True, blank=True, help_text="NH₃ µg/m³")

    # Source
    data_source = models.CharField(max_length=100, default="OpenWeatherMap")
    timestamp = models.DateTimeField(db_index=True, help_text="Time of measurement")

    class Meta:
        db_table = "air_quality"
        ordering = ["-timestamp"]
        indexes = [
            models.Index(fields=["city", "timestamp"]),
            models.Index(fields=["aqi_category", "timestamp"]),
            models.Index(fields=["latitude", "longitude", "timestamp"]),
        ]

    def __str__(self):
        return f"AQI[{self.city}] {self.aqi} @ {self.timestamp}"

    @classmethod
    def categorize_aqi(cls, aqi: float) -> str:
        if aqi <= 50:
            return cls.AQICategory.GOOD
        if aqi <= 100:
            return cls.AQICategory.SATISFACTORY
        if aqi <= 200:
            return cls.AQICategory.MODERATE
        if aqi <= 300:
            return cls.AQICategory.POOR
        if aqi <= 400:
            return cls.AQICategory.VERY_POOR
        return cls.AQICategory.SEVERE

    def save(self, *args, **kwargs):
        self.aqi_category = self.categorize_aqi(self.aqi)
        super().save(*args, **kwargs)


class MonitoredCity(models.Model):
    """
    Configuration table for cities to monitor via AQI API.
    Used by the scheduled sync task.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    city = models.CharField(max_length=100, unique=True)
    state = models.CharField(max_length=100)
    country = models.CharField(max_length=100, default="India")
    latitude = models.DecimalField(max_digits=10, decimal_places=7)
    longitude = models.DecimalField(max_digits=10, decimal_places=7)
    is_active = models.BooleanField(default=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "monitored_cities"
        ordering = ["city"]

    def __str__(self):
        return f"{self.city}, {self.state}"
