"""
Worker operations service.

Implements the staff assignment workflow:
  - Eligible-worker pool with the dynamic +3 workload threshold tiering.
  - Worker assignment with a deadline.
  - Worker completion submission (after-photo required).
  - Admin approval (rating accumulation + citizen notification) and rework.

Rating policy (cumulative points):
  - On-time completion (worker submitted at/before deadline): +1.0
  - Late completion:                                        +0.25
Sort order for assignment candidates:
  -rating_score, -on_time_completions, active_jobs_count, full name.
"""
import logging

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.notifications.models import Notification
from apps.users.models import User, UserRole
from .models import Complaint, ComplaintAuditLog, ComplaintStatus
from .services import ComplaintService, invalidate_dashboard_cache

logger = logging.getLogger("smartsphere")

BASE_WORKLOAD_THRESHOLD = 3
WORKLOAD_THRESHOLD_STEP = 3
ON_TIME_RATING_POINTS = 1.0
LATE_RATING_POINTS = 0.25

ACTIVE_JOB_STATUSES = [
    ComplaintStatus.ASSIGNED,
    ComplaintStatus.PROCESSING,
    ComplaintStatus.PENDING_VERIFICATION,
]


class WorkerOperationsService:
    """Business logic for the admin ↔ worker operations loop."""

    # ── ELIGIBLE WORKERS (+3 THRESHOLD) ────────────────────────────────────────
    @staticmethod
    def get_eligible_workers(query: str = "", profession: str = ""):
        """
        Return (workers, threshold) for the assignment picker.

        Pool = active, available workers matching the profession/name query.
        Start at T=3 showing workers with active_jobs_count < T; while EVERY
        worker in the pool has >= T jobs, raise T by +3 (3 → 6 → 9 → 12 …).
        """
        qs = (
            User.objects.filter(
                role=UserRole.WORKER,
                is_active=True,
                worker_profile__is_available=True,
            )
            .select_related("worker_profile")
            .annotate(
                active_jobs_count=Count(
                    "worker_tasks",
                    filter=Q(
                        worker_tasks__status__in=ACTIVE_JOB_STATUSES,
                        worker_tasks__is_deleted=False,
                    ),
                )
            )
        )
        if profession:
            qs = qs.filter(worker_profile__profession__iexact=profession.strip())
        if query:
            term = query.strip()
            qs = qs.filter(
                Q(worker_profile__profession__istartswith=term)
                | Q(first_name__istartswith=term)
                | Q(last_name__istartswith=term)
            )

        pool = list(qs)
        threshold = BASE_WORKLOAD_THRESHOLD
        if pool:
            while min(worker.active_jobs_count for worker in pool) >= threshold:
                threshold += WORKLOAD_THRESHOLD_STEP

        eligible = [worker for worker in pool if worker.active_jobs_count < threshold]
        eligible.sort(
            key=lambda worker: (
                -worker.worker_profile.rating_score,
                -worker.worker_profile.on_time_completions,
                worker.active_jobs_count,
                worker.get_full_name().lower(),
            )
        )
        return eligible, threshold

    # ── ASSIGNMENT ─────────────────────────────────────────────────────────────
    @staticmethod
    @transaction.atomic
    def assign_worker(
        complaint: Complaint,
        worker: User,
        deadline_at,
        changed_by: User,
    ) -> Complaint:
        if worker.role != UserRole.WORKER or not worker.is_active:
            raise ValueError("Selected account is not an active worker.")
        profile = getattr(worker, "worker_profile", None)
        if profile is None or not profile.is_available:
            raise ValueError("This worker is currently unavailable for new jobs.")
        if complaint.status not in (
            ComplaintStatus.SUBMITTED,
            ComplaintStatus.UNDER_REVIEW,
            ComplaintStatus.ASSIGNED,
            ComplaintStatus.PROCESSING,
        ):
            raise ValueError(f"Cannot assign a worker while the report is '{complaint.status}'.")
        if deadline_at is None or deadline_at <= timezone.now():
            raise ValueError("Deadline must be a future date and time.")

        previous_worker = complaint.assigned_worker.get_full_name() if complaint.assigned_worker else "None"
        complaint.assigned_worker = worker
        complaint.deadline_at = deadline_at
        complaint.assigned_at = timezone.now()
        complaint.status = ComplaintStatus.ASSIGNED
        complaint.updated_by = changed_by
        complaint.save(update_fields=[
            "assigned_worker", "deadline_at", "assigned_at", "status", "updated_by", "updated_at",
        ])

        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=changed_by,
            action="WORKER_ASSIGNED",
            old_value=f"worker={previous_worker}",
            new_value=f"worker={worker.get_full_name()} ({profile.profession})",
            notes=f"Deadline: {deadline_at.isoformat()}",
        )
        Notification.objects.create(
            user=worker,
            title="New task assigned",
            message=f'"{complaint.title}" — finish before {deadline_at:%d %b, %I:%M %p}.',
            notification_type=Notification.NotificationType.COMPLAINT_ASSIGNED,
            reference_id=str(complaint.id),
        )
        transaction.on_commit(invalidate_dashboard_cache, robust=True)
        logger.info("Complaint %s assigned to worker %s", complaint.complaint_id, worker.email)
        return complaint

    # ── WORKER COMPLETION SUBMISSION ───────────────────────────────────────────
    @staticmethod
    @transaction.atomic
    def submit_completion(
        complaint: Complaint,
        worker: User,
        after_photo,
        notes: str = "",
    ) -> Complaint:
        if complaint.assigned_worker_id != worker.id:
            raise ValueError("This report is not assigned to you.")
        if complaint.status not in (ComplaintStatus.ASSIGNED, ComplaintStatus.PROCESSING):
            raise ValueError(f"Cannot submit completion while the report is '{complaint.status}'.")
        if not after_photo:
            raise ValueError("An after-work photo is required to mark this job done.")

        complaint.after_photo = after_photo
        complaint.completion_notes = notes
        complaint.worker_completed_at = timezone.now()
        complaint.status = ComplaintStatus.PENDING_VERIFICATION
        complaint.updated_by = worker
        complaint.save(update_fields=[
            "after_photo", "completion_notes", "worker_completed_at", "status", "updated_by", "updated_at",
        ])

        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=worker,
            action="WORKER_COMPLETED",
            old_value=ComplaintStatus.ASSIGNED,
            new_value=ComplaintStatus.PENDING_VERIFICATION,
            notes=notes,
        )
        transaction.on_commit(invalidate_dashboard_cache, robust=True)
        logger.info("Complaint %s completed by worker %s — awaiting verification", complaint.complaint_id, worker.email)
        return complaint

    # ── ADMIN APPROVAL ─────────────────────────────────────────────────────────
    @staticmethod
    @transaction.atomic
    def approve_completion(complaint: Complaint, changed_by: User, notes: str = ""):
        """
        Approve the worker's submission: mark Resolved, accumulate the worker's
        on-time rating, and notify the citizen (handled by update_status).
        Returns (complaint, on_time).
        """
        if complaint.status != ComplaintStatus.PENDING_VERIFICATION:
            raise ValueError("Only reports pending verification can be approved.")

        completion_time = complaint.worker_completed_at or timezone.now()
        on_time = complaint.deadline_at is None or completion_time <= complaint.deadline_at
        complaint.completed_on_time = on_time
        complaint.save(update_fields=["completed_on_time", "updated_at"])

        updated = ComplaintService.update_status(
            complaint=complaint,
            new_status=ComplaintStatus.RESOLVED,
            changed_by=changed_by,
            notes=notes or "Worker submission verified and approved.",
        )

        worker = complaint.assigned_worker
        if worker is not None:
            profile = getattr(worker, "worker_profile", None)
            if profile is not None:
                profile.total_completed += 1
                if on_time:
                    profile.on_time_completions += 1
                    profile.rating_score = round(profile.rating_score + ON_TIME_RATING_POINTS, 2)
                else:
                    profile.rating_score = round(profile.rating_score + LATE_RATING_POINTS, 2)
                profile.save(update_fields=[
                    "total_completed", "on_time_completions", "rating_score", "updated_at",
                ])

        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=changed_by,
            action="VERIFICATION_APPROVED",
            old_value=ComplaintStatus.PENDING_VERIFICATION,
            new_value=ComplaintStatus.RESOLVED,
            notes=f"on_time={on_time}; {notes}".strip("; "),
        )
        logger.info("Complaint %s approved (on_time=%s)", complaint.complaint_id, on_time)
        return updated, on_time

    # ── REWORK ─────────────────────────────────────────────────────────────────
    @staticmethod
    @transaction.atomic
    def request_rework(complaint: Complaint, changed_by: User, notes: str = "") -> Complaint:
        if complaint.status != ComplaintStatus.PENDING_VERIFICATION:
            raise ValueError("Only reports pending verification can be sent for rework.")

        complaint.status = ComplaintStatus.ASSIGNED
        complaint.rework_count += 1
        complaint.worker_completed_at = None
        complaint.completed_on_time = None
        complaint.updated_by = changed_by
        complaint.save(update_fields=[
            "status", "rework_count", "worker_completed_at", "completed_on_time", "updated_by", "updated_at",
        ])

        ComplaintAuditLog.objects.create(
            complaint=complaint,
            changed_by=changed_by,
            action="REWORK_REQUESTED",
            old_value=ComplaintStatus.PENDING_VERIFICATION,
            new_value=ComplaintStatus.ASSIGNED,
            notes=notes,
        )
        if complaint.assigned_worker_id:
            Notification.objects.create(
                user=complaint.assigned_worker,
                title="Rework requested",
                message=f'"{complaint.title}" needs more work. {notes}'.strip(),
                notification_type=Notification.NotificationType.COMPLAINT_STATUS,
                reference_id=str(complaint.id),
            )
        transaction.on_commit(invalidate_dashboard_cache, robust=True)
        logger.info("Complaint %s sent for rework", complaint.complaint_id)
        return complaint