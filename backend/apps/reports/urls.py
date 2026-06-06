"""Reports app URLs."""
from django.urls import path
from .views import ExportComplaintsView

urlpatterns = [
    path("export/complaints/", ExportComplaintsView.as_view(), name="export-complaints"),
]
