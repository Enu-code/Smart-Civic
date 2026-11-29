"""
Staff & operations serializers.
Unified staff login (admin + worker) and admin-managed worker accounts.
"""
import phonenumbers
from django.contrib.auth.password_validation import validate_password
from phonenumbers import PhoneNumberFormat
from rest_framework import serializers

from .models import User, WorkerProfile


def normalize_phone(value: str) -> str:
    try:
        parsed = phonenumbers.parse(value, "IN")
    except phonenumbers.NumberParseException:
        raise serializers.ValidationError("Enter a valid phone number with its country code.")
    if not phonenumbers.is_valid_number(parsed):
        raise serializers.ValidationError("Enter a valid phone number with its country code.")
    return phonenumbers.format_number(parsed, PhoneNumberFormat.E164)


class StaffLoginSerializer(serializers.Serializer):
    """Single phone + password entry point for managers and workers."""

    phone = serializers.CharField(required=False, allow_blank=False, max_length=32)
    identifier = serializers.CharField(required=False, allow_blank=False, max_length=254)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = attrs.get("phone") or attrs.get("identifier")
        if not identifier:
            raise serializers.ValidationError({"phone": "Enter your staff phone number."})
        attrs["identifier"] = identifier.strip()
        return attrs


class WorkerSerializer(serializers.ModelSerializer):
    """Worker account representation for the admin console and picker."""

    full_name = serializers.SerializerMethodField()
    profession = serializers.CharField(source="worker_profile.profession", read_only=True)
    rating_score = serializers.FloatField(source="worker_profile.rating_score", read_only=True)
    on_time_completions = serializers.IntegerField(source="worker_profile.on_time_completions", read_only=True)
    total_completed = serializers.IntegerField(source="worker_profile.total_completed", read_only=True)
    is_available = serializers.BooleanField(source="worker_profile.is_available", read_only=True)
    active_jobs_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "full_name", "phone", "profession", "rating_score",
            "on_time_completions", "total_completed", "active_jobs_count",
            "is_active", "is_available", "created_at",
        ]

    def get_full_name(self, obj) -> str:
        return obj.get_full_name()


class CreateWorkerSerializer(serializers.Serializer):
    """Admin registers a worker account (password hashed with make_password)."""

    full_name = serializers.CharField(max_length=300)
    phone = serializers.CharField(max_length=32)
    password = serializers.CharField(write_only=True, min_length=8)
    profession = serializers.CharField(max_length=100)

    def validate_phone(self, value):
        normalized = normalize_phone(value)
        if User.objects.filter(phone=normalized).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return normalized

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate_profession(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Profession / role is required.")
        return value

    def validate_full_name(self, value):
        value = " ".join(value.split())
        if len(value) < 2:
            raise serializers.ValidationError("Enter the worker's full name.")
        return value


class WorkerUpdateSerializer(serializers.Serializer):
    """Manage worker status, profession, or reset the password."""

    is_active = serializers.BooleanField(required=False)
    is_available = serializers.BooleanField(required=False)
    profession = serializers.CharField(max_length=100, required=False)
    new_password = serializers.CharField(write_only=True, min_length=8, required=False)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate_profession(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Profession / role cannot be empty.")
        return value


class AssignWorkerSerializer(serializers.Serializer):
    """Assign a worker with a deadline (absolute or relative)."""

    worker_id = serializers.UUIDField()
    deadline_at = serializers.DateTimeField(required=False, allow_null=True)
    estimated_hours = serializers.FloatField(required=False, allow_null=True, min_value=0.1, max_value=24 * 30)
    time_limit_minutes = serializers.IntegerField(required=False, allow_null=True, min_value=5, max_value=60 * 24 * 30)

    def validate(self, attrs):
        if not any(attrs.get(key) for key in ("deadline_at", "estimated_hours", "time_limit_minutes")):
            raise serializers.ValidationError(
                {"deadline_at": "Provide a deadline, estimated hours, or a time limit."}
            )
        return attrs


class CompletionSubmissionSerializer(serializers.Serializer):
    """Worker marks a job done — after photo is mandatory."""

    after_photo = serializers.ImageField()
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class VerificationActionSerializer(serializers.Serializer):
    """Admin approve / rework notes."""

    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True)


class WorkerProfileSummarySerializer(serializers.ModelSerializer):
    active_jobs_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = WorkerProfile
        fields = [
            "profession", "rating_score", "on_time_completions",
            "total_completed", "is_available", "active_jobs_count",
        ]