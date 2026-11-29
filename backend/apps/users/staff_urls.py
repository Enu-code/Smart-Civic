"""Staff & operations URL configuration (mounted at /api/v1/staff/)."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .staff_views import StaffLoginView, WorkerViewSet

router = DefaultRouter()
router.register("workers", WorkerViewSet, basename="staff-workers")

urlpatterns = [
    path("login/", StaffLoginView.as_view(), name="staff-login"),
    path("", include(router.urls)),
]