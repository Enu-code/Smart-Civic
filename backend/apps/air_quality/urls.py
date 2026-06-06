"""Air Quality app URLs."""
from django.urls import path
from .views import CurrentAQIView, AQIHistoryView, AQITrendsView, MonitoredCitiesView

urlpatterns = [
    path("current/", CurrentAQIView.as_view(), name="aqi-current"),
    path("history/", AQIHistoryView.as_view(), name="aqi-history"),
    path("trends/", AQITrendsView.as_view(), name="aqi-trends"),
    path("cities/", MonitoredCitiesView.as_view(), name="aqi-cities"),
]
