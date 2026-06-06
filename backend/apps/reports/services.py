"""
Reports app — Service layer.
Generates CSV and PDF exports for analytics.
"""
import csv
from io import StringIO
from django.utils import timezone
from apps.complaints.models import Complaint

class ReportService:
    @classmethod
    def generate_complaint_csv(cls, queryset) -> str:
        """Generate CSV string from complaint queryset."""
        output = StringIO()
        writer = csv.writer(output)

        writer.writerow([
            "Complaint ID", "Title", "Category", "Severity", "Status",
            "City", "Department", "Submitted At", "Resolved At", "Resolution Hours"
        ])

        for c in queryset:
            writer.writerow([
                c.complaint_id,
                c.title,
                c.category,
                c.severity,
                c.status,
                c.city,
                c.department.name if c.department else "",
                c.created_at.strftime("%Y-%m-%d %H:%M:%S") if c.created_at else "",
                c.resolved_at.strftime("%Y-%m-%d %H:%M:%S") if c.resolved_at else "",
                c.resolution_time_hours or "",
            ])

        return output.getvalue()
