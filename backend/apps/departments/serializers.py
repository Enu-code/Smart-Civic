"""Departments app serializers."""
from rest_framework import serializers
from .models import Department


class DepartmentSerializer(serializers.ModelSerializer):
    resolution_rate = serializers.FloatField(read_only=True)

    class Meta:
        model = Department
        fields = [
            "id", "name", "code", "department_type", "description",
            "email", "phone", "head_name", "city", "state", "is_active",
            "avg_resolution_days", "total_assigned", "total_resolved",
            "resolution_rate", "created_at",
        ]
        read_only_fields = [
            "id", "created_at", "total_assigned", "total_resolved",
            "avg_resolution_days", "resolution_rate",
        ]


class DepartmentListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for dropdowns/foreign key choices."""

    class Meta:
        model = Department
        fields = ["id", "name", "code", "department_type", "city"]
