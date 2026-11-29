"""
Main URL configuration for SmartSphere.
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)
from apps.reports.views import CitizenDashboardSummaryView

api_v1_patterns = [
    path("dashboard/summary/", CitizenDashboardSummaryView.as_view(), name="citizen-dashboard-summary"),
    # Auth & Users
    path("auth/", include("apps.users.urls")),

    # Staff & Operations (unified login + worker management)
    path("staff/", include("apps.users.staff_urls")),

    # Worker portal
    path("worker/", include("apps.complaints.worker_urls")),

    # Complaints
    path("complaints/", include("apps.complaints.urls")),

    # Maps & Geo
    path("map/", include("apps.maps.urls")),

    # Analytics
    path("analytics/", include("apps.analytics.urls")),

    # Departments
    path("departments/", include("apps.departments.urls")),

    # Notifications
    path("notifications/", include("apps.notifications.urls")),

    # Reports
    path("reports/", include("apps.reports.urls")),
]

urlpatterns = [
    # Django Admin
    path("admin/", admin.site.urls),

    # API v1
    path("api/v1/", include(api_v1_patterns)),

    # OpenAPI Schema
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),

    # Prometheus Metrics
    path("", include("django_prometheus.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
