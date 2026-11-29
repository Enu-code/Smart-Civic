"""Notifications app URLs."""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CitizenNotificationViewSet, NotificationViewSet

router = DefaultRouter()
router.register("citizen", CitizenNotificationViewSet, basename="citizen-notifications")
router.register("", NotificationViewSet, basename="notifications")

urlpatterns = [path("", include(router.urls))]
