"""Notifications app views."""
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ReadOnlyModelViewSet

from utils.response import success_response
from .models import CitizenNotification, Notification
from .serializers import CitizenNotificationSerializer, NotificationSerializer


class NotificationViewSet(ReadOnlyModelViewSet):
    """
    User's in-app notifications.
    Read-only, except for marking as read.
    """
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=False, methods=["post"], url_path="mark-all-read")
    def mark_all_read(self, request):
        """Mark all unread notifications as read."""
        count = self.get_queryset().filter(is_read=False).update(is_read=True)
        return success_response(message=f"Marked {count} notifications as read")

    @action(detail=True, methods=["post"], url_path="mark-read")
    def mark_read(self, request, pk=None):
        """Mark a specific notification as read."""
        notification = self.get_object()
        notification.is_read = True
        notification.save(update_fields=["is_read"])
        return success_response(message="Notification marked as read")


class CitizenNotificationViewSet(ReadOnlyModelViewSet):
    """
    Citizen-facing "your report is Done" notifications.
    Mounted at /api/v1/notifications/citizen/.
    """

    serializer_class = CitizenNotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            CitizenNotification.objects.filter(citizen=self.request.user)
            .select_related("complaint")
        )

    def list(self, request):
        notifications = self.get_queryset()[:50]
        unread_count = self.get_queryset().filter(is_read=False).count()
        return success_response(data={
            "notifications": CitizenNotificationSerializer(notifications, many=True).data,
            "unread_count": unread_count,
        })

    @action(detail=True, methods=["post"], url_path="read")
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.save(update_fields=["is_read", "updated_at"])
        return success_response(message="Notification marked as read")

    @action(detail=False, methods=["post"], url_path="read-all")
    def mark_all_read(self, request):
        count = self.get_queryset().filter(is_read=False).update(is_read=True)
        return success_response(message=f"Marked {count} notifications as read")
