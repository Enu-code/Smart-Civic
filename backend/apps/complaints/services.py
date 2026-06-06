"""
Complaints app — Service layer.
Business logic: creation, status transitions, audit logging, upvotes.
"""
import logging
from django.utils import timezone
from django.db import transaction

from .models import Complaint, ComplaintAuditLog, ComplaintStatus, ComplaintUpvote
from .repositories import ComplaintRepository

logger = logging.getLogger("smartsphere")


class ComplaintService:
    """Core business operations on complaints."""

    @staticmethod
    @transaction.atomic
    def create_complaint(data: dict, submitted_by) -> Complaint:
        """
        Create a new complaint, auto-generate complaint_id.
        Triggers async AI categorization.
        """
        complaint = Complaint.objects.create(
            title=data["title"],
            description=data["description"],
            category=data.get("category", "OTHER"),
            severity=data.get("severity", 2),
            latitude=data.get("latitude"),
            longitude=data.get("longitude"),
            address=data.get("address", ""),
            city=data.get("city", ""),
            state=data.get("state", ""),
            pincode=data.get("pincode", ""),
            image=data.get("image"),
            department_id=data.get("department"),
            submitted_by=submitted_by,
            created_by=submitted_by,
        )

        # Audit log
        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=submitted_by,
            action="CREATED",
            new_value=ComplaintStatus.SUBMITTED,
            notes=f"Complaint submitted by {submitted_by.email}",
        )

        # Update user stats
        profile = submitted_by.profile
        profile.total_complaints = Complaint.objects.filter(
            submitted_by=submitted_by, is_deleted=False
        ).count()
        profile.save(update_fields=["total_complaints"])

        # Trigger async AI processing
        from apps.complaints.tasks import run_ai_categorization
        run_ai_categorization.delay(str(complaint.id))

        # Trigger duplicate check
        from apps.complaints.tasks import check_for_duplicates
        check_for_duplicates.delay(str(complaint.id))

        logger.info("Complaint created: %s by %s", complaint.complaint_id, submitted_by.email)
        return complaint

    @staticmethod
    @transaction.atomic
    def update_status(
        complaint: Complaint,
        new_status: str,
        changed_by,
        notes: str = "",
    ) -> Complaint:
        """
        Transition complaint status with validation and audit logging.
        Triggers notifications on state change.
        """
        allowed_transitions = {
            ComplaintStatus.SUBMITTED: [
                ComplaintStatus.UNDER_REVIEW, ComplaintStatus.REJECTED, ComplaintStatus.DUPLICATE
            ],
            ComplaintStatus.UNDER_REVIEW: [
                ComplaintStatus.ASSIGNED, ComplaintStatus.REJECTED
            ],
            ComplaintStatus.ASSIGNED: [ComplaintStatus.PROCESSING, ComplaintStatus.REJECTED],
            ComplaintStatus.PROCESSING: [ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED],
            ComplaintStatus.RESOLVED: [],
            ComplaintStatus.REJECTED: [],
            ComplaintStatus.DUPLICATE: [],
        }

        valid_next = allowed_transitions.get(complaint.status, [])
        if new_status not in valid_next:
            raise ValueError(
                f"Cannot transition from '{complaint.status}' to '{new_status}'. "
                f"Allowed: {valid_next}"
            )

        old_status = complaint.status
        complaint.status = new_status

        # Set timestamps based on transition
        if new_status == ComplaintStatus.ASSIGNED:
            complaint.assigned_at = timezone.now()
        elif new_status == ComplaintStatus.RESOLVED:
            complaint.resolved_at = timezone.now()
            if complaint.created_at:
                delta = complaint.resolved_at - complaint.created_at
                complaint.resolution_time_hours = round(delta.total_seconds() / 3600, 2)
            # Update user stats
            profile = complaint.submitted_by.profile
            profile.resolved_complaints = Complaint.objects.filter(
                submitted_by=complaint.submitted_by,
                status=ComplaintStatus.RESOLVED,
            ).count() + 1
            profile.reputation_score += 10
            profile.save(update_fields=["resolved_complaints", "reputation_score"])

        complaint.updated_by = changed_by
        complaint.save()

        # Audit log
        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=changed_by,
            action="STATUS_CHANGED",
            old_value=old_status,
            new_value=new_status,
            notes=notes,
        )

        # Notify submitter
        from apps.notifications.tasks import send_complaint_status_notification
        send_complaint_status_notification.delay(
            str(complaint.id), old_status, new_status
        )

        logger.info(
            "Complaint %s: %s → %s by %s",
            complaint.complaint_id, old_status, new_status, changed_by.email
        )
        return complaint

    @staticmethod
    @transaction.atomic
    def assign_complaint(complaint: Complaint, department_id: str, assigned_to_id: str = None, changed_by=None) -> Complaint:
        """Assign complaint to a department and optionally an officer."""
        old_dept = str(complaint.department_id) if complaint.department_id else "None"

        complaint.department_id = department_id
        if assigned_to_id:
            complaint.assigned_to_id = assigned_to_id
        complaint.assigned_at = timezone.now()
        complaint.updated_by = changed_by
        complaint.save(update_fields=["department_id", "assigned_to_id", "assigned_at", "updated_by", "updated_at"])

        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=changed_by,
            action="ASSIGNED",
            old_value=f"dept={old_dept}",
            new_value=f"dept={department_id}",
        )
        return complaint

    @staticmethod
    @transaction.atomic
    def toggle_upvote(complaint: Complaint, user) -> dict:
        """Toggle upvote on a complaint. Returns {upvoted: bool, count: int}."""
        existing = ComplaintUpvote.objects.filter(complaint=complaint, user=user).first()
        if existing:
            existing.delete()
            complaint.upvotes = max(0, complaint.upvotes - 1)
            complaint.save(update_fields=["upvotes"])
            return {"upvoted": False, "count": complaint.upvotes}
        else:
            ComplaintUpvote.objects.create(complaint=complaint, user=user)
            complaint.upvotes += 1
            complaint.save(update_fields=["upvotes"])
            return {"upvoted": True, "count": complaint.upvotes}

    @staticmethod
    def increment_views(complaint_id: str) -> None:
        """Atomically increment view count."""
        Complaint.objects.filter(id=complaint_id).update(views=F("views") + 1)
