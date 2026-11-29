"""
Complaints app serializers.
"""
from rest_framework import serializers
from apps.users.serializers import UserSerializer
from apps.departments.serializers import DepartmentListSerializer
from utils.validators import validate_voice_audio
from .models import Complaint, ComplaintAttachment, ComplaintAuditLog, ComplaintCategory, ComplaintStatus


class ComplaintAttachmentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ComplaintAttachment
        fields = ["id", "url", "mime_type", "file_size", "captured_at", "created_at"]

    def get_url(self, obj):
        if not obj.file:
            return ""
        url = obj.file.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request and url.startswith("/") else url


class ComplaintAuditLogSerializer(serializers.ModelSerializer):
    changed_by = serializers.SerializerMethodField()

    class Meta:
        model = ComplaintAuditLog
        fields = ["id", "action", "old_value", "new_value", "notes", "changed_by", "created_at"]

    def get_changed_by(self, obj):
        if obj.changed_by:
            return {"id": obj.changed_by.id, "name": obj.changed_by.get_full_name()}
        return None


class ComplaintListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for list views."""
    submitted_by_name = serializers.SerializerMethodField()
    submitted_by_id = serializers.SerializerMethodField()
    department_name = serializers.SerializerMethodField()
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)
    photos = ComplaintAttachmentSerializer(source="attachments", many=True, read_only=True)
    voice_audio_url = serializers.SerializerMethodField()
    assigned_worker_name = serializers.SerializerMethodField()
    assigned_worker_profession = serializers.SerializerMethodField()

    class Meta:
        model = Complaint
        fields = [
            "id", "complaint_id", "title", "description", "category", "category_display",
            "severity", "severity_display", "status", "status_display",
            "latitude", "longitude", "city", "state", "pincode", "address", "image", "image_url", "upvotes", "views",
            "submitted_by_name", "submitted_by_id", "department_name",
            "is_duplicate", "created_at", "photos", "voice_language", "voice_transcript", "voice_audio_url",
            "damage_detection",
            "assigned_worker", "assigned_worker_name", "assigned_worker_profession",
            "deadline_at", "worker_completed_at", "completed_on_time", "rework_count",
        ]

    def get_submitted_by_name(self, obj):
        return obj.submitted_by.get_full_name() if obj.submitted_by else None

    def get_submitted_by_id(self, obj):
        return str(obj.submitted_by_id) if obj.submitted_by_id else None

    def get_department_name(self, obj):
        return obj.department.name if obj.department else None

    def get_assigned_worker_name(self, obj):
        return obj.assigned_worker.get_full_name() if obj.assigned_worker else None

    def get_assigned_worker_profession(self, obj):
        if not obj.assigned_worker:
            return None
        profile = getattr(obj.assigned_worker, "worker_profile", None)
        return profile.profession if profile else None

    def get_voice_audio_url(self, obj):
        if not obj.voice_audio:
            return ""
        url = obj.voice_audio.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request and url.startswith("/") else url


class ComplaintDetailSerializer(serializers.ModelSerializer):
    """Full detail serializer with related data."""
    submitted_by = UserSerializer(read_only=True)
    department = DepartmentListSerializer(read_only=True)
    audit_logs = ComplaintAuditLogSerializer(many=True, read_only=True)
    photos = ComplaintAttachmentSerializer(source="attachments", many=True, read_only=True)
    voice_audio_url = serializers.SerializerMethodField()
    after_photo_url = serializers.SerializerMethodField()
    assigned_worker = serializers.SerializerMethodField()
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id", "complaint_id", "title", "description",
            "category", "category_display", "ai_category", "ai_summary",
            "severity", "severity_display", "status", "status_display",
            "submitted_by", "department",
            "latitude", "longitude", "address", "city", "state", "pincode",
            "image", "image_url", "photos", "voice_language", "voice_transcript", "voice_audio_url",
            "is_duplicate", "duplicate_of", "ai_confidence_score", "damage_detection",
            "resolution_notes", "resolved_at", "resolution_time_hours",
            "upvotes", "views",
            "assigned_worker", "deadline_at", "after_photo_url", "completion_notes",
            "worker_completed_at", "completed_on_time", "rework_count",
            "assigned_at", "created_at", "updated_at",
            "audit_logs",
        ]
        read_only_fields = [
            "id", "complaint_id", "ai_category", "ai_summary",
            "is_duplicate", "duplicate_of", "ai_confidence_score",
            "resolution_time_hours", "resolved_at", "upvotes", "views",
            "created_at", "updated_at",
        ]

    def get_voice_audio_url(self, obj):
        if not obj.voice_audio:
            return ""
        url = obj.voice_audio.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request and url.startswith("/") else url

    def get_after_photo_url(self, obj):
        if not obj.after_photo:
            return ""
        url = obj.after_photo.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request and url.startswith("/") else url

    def get_assigned_worker(self, obj):
        worker = obj.assigned_worker
        if worker is None:
            return None
        profile = getattr(worker, "worker_profile", None)
        return {
            "id": str(worker.id),
            "full_name": worker.get_full_name(),
            "phone": worker.phone,
            "profession": profile.profession if profile else "",
            "rating_score": profile.rating_score if profile else 0.0,
        }


class CreateComplaintSerializer(serializers.Serializer):
    """Validated input for complaint creation."""
    title = serializers.CharField(max_length=300)
    description = serializers.CharField(max_length=2000)
    category = serializers.ChoiceField(choices=ComplaintCategory.choices, default="OTHER")
    severity = serializers.IntegerField(min_value=1, max_value=4, default=2)
    # FloatField accepts raw browser GPS precision (e.g. 22.572646382947293);
    # the model's DecimalField(12, 7) quantizes on save. A DecimalField here
    # would reject full-precision floats with "no more than 10 digits in total".
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)
    address = serializers.CharField(max_length=500, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True)
    pincode = serializers.CharField(max_length=10, required=False, allow_blank=True)
    image = serializers.ImageField(required=False, allow_null=True)
    images = serializers.ListField(child=serializers.ImageField(), required=False, allow_empty=True, max_length=2)
    voice_language = serializers.ChoiceField(choices=["bn-IN", "hi-IN", "en-IN"], required=False, allow_blank=True)
    voice_transcript = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    voice_audio = serializers.FileField(required=False, allow_null=True, validators=[validate_voice_audio])
    damage_detection = serializers.JSONField(required=False, allow_null=True)
    department = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        lat = attrs.get("latitude")
        lon = attrs.get("longitude")
        if (lat is None) != (lon is None):
            raise serializers.ValidationError(
                "Both latitude and longitude must be provided together."
            )
        if lat is not None and not (-90 <= lat <= 90):
            raise serializers.ValidationError({"latitude": "Latitude must be between -90 and 90."})
        if lon is not None and not (-180 <= lon <= 180):
            raise serializers.ValidationError({"longitude": "Longitude must be between -180 and 180."})
        if attrs.get("image") and attrs.get("images"):
            raise serializers.ValidationError({"images": "Send evidence using either image or images, not both."})
        return attrs


class UpdateComplaintSerializer(serializers.Serializer):
    """Partial update — only non-status fields."""
    title = serializers.CharField(max_length=300, required=False)
    description = serializers.CharField(max_length=2000, required=False)
    category = serializers.ChoiceField(choices=ComplaintCategory.choices, required=False)
    severity = serializers.IntegerField(min_value=1, max_value=4, required=False)
    address = serializers.CharField(max_length=500, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)


class StatusUpdateSerializer(serializers.Serializer):
    """Input for status transition."""
    status = serializers.ChoiceField(choices=ComplaintStatus.choices)
    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True)


class AssignComplaintSerializer(serializers.Serializer):
    """Assign a complaint to a department/officer."""
    department = serializers.UUIDField()
    assigned_to = serializers.UUIDField(required=False, allow_null=True)


class LocationComplaintSerializer(serializers.Serializer):
    """Input for location-based complaint submission."""
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    complaint_id = serializers.UUIDField()
