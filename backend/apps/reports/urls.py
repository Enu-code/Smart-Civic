"""Reports app URLs."""
from django.urls import path
from .views import (
    AdminDashboardSummaryView, AdminReportDetailView, AdminReportMapView,
    AdminReportStatusView, AdminReportsView,
    ExportComplaintsView, MyReportsView,
)

urlpatterns = [
    path("my/", MyReportsView.as_view(), name="my-reports"),
    path("export/complaints/", ExportComplaintsView.as_view(), name="export-complaints"),
    path("admin/reports/", AdminReportsView.as_view(), name="admin-reports"),
    path("admin/reports/map/", AdminReportMapView.as_view(), name="admin-reports-map"),
    path("admin/reports/<uuid:pk>/", AdminReportDetailView.as_view(), name="admin-report-detail"),
    path("admin/reports/<uuid:pk>/status/", AdminReportStatusView.as_view(), name="admin-report-status"),
    path("admin/dashboard/summary/", AdminDashboardSummaryView.as_view(), name="admin-dashboard-summary"),
]
