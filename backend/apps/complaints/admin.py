"""Complaints app Django Admin."""
from django.contrib import admin
from django.utils.html import format_html
from .models import Complaint, ComplaintAuditLog, ComplaintUpvote


class ComplaintAuditLogInline(admin.TabularInline):
    model = ComplaintAuditLog
    extra = 0
    readonly_fields = ["action", "old_value", "new_value", "notes", "changed_by", "created_at"]
    can_delete = False


@admin.register(Complaint)
class ComplaintAdmin(admin.ModelAdmin):
    inlines = [ComplaintAuditLogInline]
    list_display = [
        "complaint_id", "title", "category", "severity", "status",
        "city", "submitted_by", "department", "is_duplicate", "created_at"
    ]
    list_filter = ["status", "category", "severity", "city", "is_duplicate"]
    search_fields = ["complaint_id", "title", "description", "address", "city"]
    ordering = ["-created_at"]
    readonly_fields = [
        "complaint_id", "ai_category", "ai_summary", "ai_confidence_score",
        "resolution_time_hours", "resolved_at", "upvotes", "views", "created_at", "updated_at"
    ]
    fieldsets = (
        ("Complaint Info", {
            "fields": ("complaint_id", "title", "description", "category", "severity", "status")
        }),
        ("AI Analysis", {
            "fields": ("ai_category", "ai_summary", "ai_confidence_score", "is_duplicate", "duplicate_of")
        }),
        ("Location", {
            "fields": ("latitude", "longitude", "address", "city", "state", "pincode")
        }),
        ("Assignment", {
            "fields": ("submitted_by", "department", "assigned_to", "assigned_at")
        }),
        ("Resolution", {
            "fields": ("resolution_notes", "resolved_at", "resolution_time_hours")
        }),
        ("Engagement", {
            "fields": ("upvotes", "views")
        }),
        ("Timestamps", {
            "fields": ("created_at", "updated_at")
        }),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("submitted_by", "department")
