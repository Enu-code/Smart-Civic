"""Maps app URLs."""
from django.urls import path
from .views import (
    ComplaintMapView, HeatmapView, TopAreasView,
    ClusterView, NearbyComplaintsView,
)

urlpatterns = [
    path("complaints/", ComplaintMapView.as_view(), name="map-complaints"),
    path("heatmap/", HeatmapView.as_view(), name="map-heatmap"),
    path("top-areas/", TopAreasView.as_view(), name="map-top-areas"),
    path("cluster/", ClusterView.as_view(), name="map-cluster"),
    path("nearby/", NearbyComplaintsView.as_view(), name="map-nearby"),
]
