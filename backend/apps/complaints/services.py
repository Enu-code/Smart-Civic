"""
Complaints app — Service layer.
Business logic: creation, status transitions, audit logging, upvotes.
"""
import logging
import hashlib
import mimetypes
from django.utils import timezone
from django.db import transaction

from .models import Complaint, ComplaintAttachment, ComplaintAuditLog, ComplaintStatus, ComplaintUpvote
from .repositories import ComplaintRepository
from apps.users.models import UserProfile

logger = logging.getLogger("smartsphere")


def invalidate_dashboard_cache() -> None:
    """Keep the analytics overview fresh after any complaint mutation."""
    from django.core.cache import cache
    try:
        cache.delete("analytics:overview")
    except Exception:
        logger.warning("Could not invalidate the analytics cache", exc_info=True)


class ComplaintService:
    """Core business operations on complaints."""

    @staticmethod
    @transaction.atomic
    def create_complaint(data: dict, submitted_by) -> Complaint:
        """
        Create a new complaint, auto-generate complaint_id.
        Triggers async AI categorization.
        """
        data = dict(data)
        image = data.pop("image", None)
        images = data.pop("images", [])
        if image:
            images = [image]
        if len(images) > 2:
            raise ValueError("A report can include at most two photos.")
        complaint = Complaint.objects.create(
            title=data["title"],
            description=data["description"],
            voice_language=data.get("voice_language", ""),
            voice_transcript=data.get("voice_transcript", ""),
            voice_audio=data.get("voice_audio"),
            category=data.get("category", "OTHER"),
            severity=data.get("severity", 2),
            latitude=data.get("latitude"),
            longitude=data.get("longitude"),
            address=data.get("address", ""),
            city=data.get("city", ""),
            state=data.get("state", ""),
            pincode=data.get("pincode", ""),
            # New evidence is stored as attachment rows. The legacy single-image
            # field remains readable for reports created by older clients.
            image=None,
            department_id=data.get("department"),
            damage_detection=data.get("damage_detection"),
            submitted_by=submitted_by,
            created_by=submitted_by,
        )

        for upload in images:
            upload.seek(0)
            digest = hashlib.sha256(upload.read()).hexdigest()
            upload.seek(0)
            ComplaintAttachment.objects.create(
                complaint=complaint,
                file=upload,
                mime_type=getattr(upload, "content_type", None) or mimetypes.guess_type(upload.name)[0] or "application/octet-stream",
                file_size=upload.size,
                file_hash=digest,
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
        profile, _ = UserProfile.objects.get_or_create(user=submitted_by)
        profile.total_complaints = Complaint.objects.filter(
            submitted_by=submitted_by, is_deleted=False
        ).count()
        profile.save(update_fields=["total_complaints"])

        # Optional background workers must not roll back a real complaint if the
        # broker is unavailable. AI services remain explicitly disabled until configured.
        transaction.on_commit(lambda: ComplaintService._queue_background_checks(str(complaint.id)), robust=True)
        transaction.on_commit(invalidate_dashboard_cache, robust=True)

        logger.info("Complaint created: %s by %s", complaint.complaint_id, submitted_by.email)
        return complaint

    @staticmethod
    def _queue_background_checks(complaint_id: str) -> None:
        from apps.complaints.tasks import check_for_duplicates
        from utils.background import dispatch_task
        dispatch_task(check_for_duplicates, complaint_id)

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
                ComplaintStatus.UNDER_REVIEW, ComplaintStatus.ASSIGNED, ComplaintStatus.RESOLVED,
                ComplaintStatus.REJECTED, ComplaintStatus.DUPLICATE
            ],
            ComplaintStatus.UNDER_REVIEW: [
                ComplaintStatus.SUBMITTED, ComplaintStatus.ASSIGNED, ComplaintStatus.PROCESSING,
                ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED
            ],
            ComplaintStatus.ASSIGNED: [
                ComplaintStatus.PROCESSING, ComplaintStatus.PENDING_VERIFICATION,
                ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED
            ],
            ComplaintStatus.PROCESSING: [
                ComplaintStatus.UNDER_REVIEW, ComplaintStatus.PENDING_VERIFICATION,
                ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED
            ],
            ComplaintStatus.PENDING_VERIFICATION: [
                ComplaintStatus.RESOLVED, ComplaintStatus.ASSIGNED, ComplaintStatus.REJECTED
            ],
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
            # Update user stats (submitter may have been deleted — SET_NULL)
            if complaint.submitted_by_id:
                profile, _ = UserProfile.objects.get_or_create(user=complaint.submitted_by)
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

        # In-app notification for the reporting citizen when their issue is Done.
        if new_status == ComplaintStatus.RESOLVED and complaint.submitted_by_id:
            from apps.notifications.models import CitizenNotification
            CitizenNotification.objects.create(
                citizen=complaint.submitted_by,
                complaint=complaint,
                title="Report verified & marked Done",
                message=(
                    f'Your report "{complaint.title}" ({complaint.get_category_display()}) '
                    "has been verified and marked Done!"
                ),
            )

        # Notify submitter
        transaction.on_commit(
            lambda: ComplaintService._queue_status_notification(str(complaint.id), old_status, new_status),
            robust=True,
        )
        transaction.on_commit(invalidate_dashboard_cache, robust=True)

        logger.info(
            "Complaint %s: %s → %s by %s",
            complaint.complaint_id, old_status, new_status, changed_by.email
        )
        return complaint

    @staticmethod
    def _queue_status_notification(complaint_id: str, old_status: str, new_status: str) -> None:
        from apps.notifications.tasks import send_complaint_status_notification
        from utils.background import dispatch_task
        dispatch_task(send_complaint_status_notification, complaint_id, old_status, new_status)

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
        transaction.on_commit(invalidate_dashboard_cache, robust=True)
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
