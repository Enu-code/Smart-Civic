"""
Worker portal views (mounted at /api/v1/worker/).

  GET  /worker/tasks/              — Reports assigned to the logged-in worker
  POST /worker/tasks/{id}/complete/ — Submit after-photo + notes for verification
"""
import logging

from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import GenericViewSet

from utils.permissions import IsWorker
from utils.response import error_response, success_response, validation_error_response
from .models import Complaint, ComplaintStatus
from .operations import WorkerOperationsService
from .serializers import ComplaintDetailSerializer

logger = logging.getLogger("smartsphere")


class WorkerTaskViewSet(GenericViewSet):
    """Assigned-task feed and completion submission for field workers."""

    permission_classes = [IsAuthenticated, IsWorker]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = (
            Complaint.objects.filter(assigned_worker=self.request.user, is_deleted=False)
            .select_related("submitted_by", "department", "assigned_worker", "assigned_worker__worker_profile")
            .prefetch_related("attachments", "audit_logs", "audit_logs__changed_by")
        )
        status_filter = (self.request.query_params.get("status") or "").strip()
        if status_filter == "active":
            qs = qs.filter(status__in=[ComplaintStatus.ASSIGNED, ComplaintStatus.PROCESSING])
        elif status_filter == "pending":
            qs = qs.filter(status=ComplaintStatus.PENDING_VERIFICATION)
        elif status_filter == "completed":
            qs = qs.filter(status=ComplaintStatus.RESOLVED)
        elif status_filter:
            qs = qs.filter(status=status_filter)
        return qs.order_by("-assigned_at", "-created_at")

    def list(self, request):
        tasks = self.get_queryset()
        return success_response(
            data=ComplaintDetailSerializer(tasks, many=True, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        from apps.users.staff_serializers import CompletionSubmissionSerializer

        try:
            complaint = self.get_queryset().get(id=pk)
        except (Complaint.DoesNotExist, ValueError):
            return error_response("Task not found", status_code=404)

        serializer = CompletionSubmissionSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            updated = WorkerOperationsService.submit_completion(
                complaint=complaint,
                worker=request.user,
                after_photo=serializer.validated_data["after_photo"],
                notes=serializer.validated_data.get("notes", ""),
            )
        except ValueError as exc:
            return error_response(str(exc))

        return success_response(
            data=ComplaintDetailSerializer(updated, context={"request": request}).data,
            message="Work submitted. An administrator will verify your photos.",
        )