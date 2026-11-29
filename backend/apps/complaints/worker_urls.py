"""Worker portal URL configuration (mounted at /api/v1/worker/)."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .worker_views import WorkerTaskViewSet

router = DefaultRouter()
router.register("tasks", WorkerTaskViewSet, basename="worker-tasks")

urlpatterns = [path("", include(router.urls))]