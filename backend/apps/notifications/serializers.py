"""Notifications app serializers."""
from rest_framework import serializers
from .models import CitizenNotification, Notification

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "notification_type", "is_read", "reference_id", "created_at"]


class CitizenNotificationSerializer(serializers.ModelSerializer):
    complaint_id = serializers.SerializerMethodField()
    complaint_title = serializers.SerializerMethodField()
    complaint_category = serializers.SerializerMethodField()

    class Meta:
        model = CitizenNotification
        fields = [
            "id", "title", "message", "is_read", "created_at",
            "complaint_id", "complaint_title", "complaint_category",
        ]

    def get_complaint_id(self, obj):
        return str(obj.complaint_id) if obj.complaint_id else None

    def get_complaint_title(self, obj):
        return obj.complaint.title if obj.complaint else None

    def get_complaint_category(self, obj):
        return obj.complaint.get_category_display() if obj.complaint else None
