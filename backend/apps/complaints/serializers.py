"""
Complaints app serializers.
"""
from rest_framework import serializers
from apps.users.serializers import UserSerializer
from apps.departments.serializers import DepartmentListSerializer
from .models import Complaint, ComplaintAuditLog, ComplaintCategory, ComplaintStatus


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
    department_name = serializers.SerializerMethodField()
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id", "complaint_id", "title", "category", "category_display",
            "severity", "severity_display", "status", "status_display",
            "city", "address", "upvotes", "views",
            "submitted_by_name", "department_name",
            "is_duplicate", "created_at",
        ]

    def get_submitted_by_name(self, obj):
        return obj.submitted_by.get_full_name() if obj.submitted_by else None

    def get_department_name(self, obj):
        return obj.department.name if obj.department else None


class ComplaintDetailSerializer(serializers.ModelSerializer):
    """Full detail serializer with related data."""
    submitted_by = UserSerializer(read_only=True)
    department = DepartmentListSerializer(read_only=True)
    audit_logs = ComplaintAuditLogSerializer(many=True, read_only=True)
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
            "image", "image_url",
            "is_duplicate", "duplicate_of", "ai_confidence_score",
            "resolution_notes", "resolved_at", "resolution_time_hours",
            "upvotes", "views",
            "assigned_at", "created_at", "updated_at",
            "audit_logs",
        ]
        read_only_fields = [
            "id", "complaint_id", "ai_category", "ai_summary",
            "is_duplicate", "duplicate_of", "ai_confidence_score",
            "resolution_time_hours", "resolved_at", "upvotes", "views",
            "created_at", "updated_at",
        ]


class CreateComplaintSerializer(serializers.Serializer):
    """Validated input for complaint creation."""
    title = serializers.CharField(max_length=300)
    description = serializers.CharField(max_length=2000)
    category = serializers.ChoiceField(choices=ComplaintCategory.choices, default="OTHER")
    severity = serializers.IntegerField(min_value=1, max_value=4, default=2)
    latitude = serializers.DecimalField(max_digits=10, decimal_places=7, required=False, allow_null=True)
    longitude = serializers.DecimalField(max_digits=10, decimal_places=7, required=False, allow_null=True)
    address = serializers.CharField(max_length=500, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True)
    pincode = serializers.CharField(max_length=10, required=False, allow_blank=True)
    image = serializers.ImageField(required=False, allow_null=True)
    department = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        lat = attrs.get("latitude")
        lon = attrs.get("longitude")
        if (lat is None) != (lon is None):
            raise serializers.ValidationError(
                "Both latitude and longitude must be provided together."
            )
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
    latitude = serializers.DecimalField(max_digits=10, decimal_places=7)
    longitude = serializers.DecimalField(max_digits=10, decimal_places=7)
    complaint_id = serializers.UUIDField()
