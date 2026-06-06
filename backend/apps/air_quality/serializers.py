"""Air Quality app serializers."""
from rest_framework import serializers
from .models import AirQuality, MonitoredCity


class AirQualitySerializer(serializers.ModelSerializer):
    aqi_category_display = serializers.CharField(source="get_aqi_category_display", read_only=True)

    class Meta:
        model = AirQuality
        fields = [
            "id", "city", "state", "country",
            "latitude", "longitude",
            "aqi", "aqi_category", "aqi_category_display",
            "pm25", "pm10", "co", "no2", "so2", "ozone", "nh3",
            "data_source", "timestamp",
        ]


class AQICurrentSerializer(serializers.Serializer):
    """Lightweight current AQI per city."""
    city = serializers.CharField()
    aqi = serializers.FloatField()
    aqi_category = serializers.CharField()
    pm25 = serializers.FloatField(allow_null=True)
    timestamp = serializers.DateTimeField()


class AQITrendSerializer(serializers.Serializer):
    """AQI trend data point for charting."""
    timestamp = serializers.DateTimeField()
    aqi = serializers.FloatField()
    pm25 = serializers.FloatField(allow_null=True)
    pm10 = serializers.FloatField(allow_null=True)


class MonitoredCitySerializer(serializers.ModelSerializer):
    class Meta:
        model = MonitoredCity
        fields = ["id", "city", "state", "latitude", "longitude", "is_active", "last_synced_at"]
