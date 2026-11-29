"""
Complaints app ViewSet.
Full CRUD + status lifecycle + location + upvote endpoints.
"""
import base64
import logging
import re
import django_filters
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import GenericViewSet

from utils.pagination import StandardResultsPagination
from utils.permissions import IsAuthority, IsModerator, IsComplaintOwner
from utils.response import (
    created_response, error_response, no_content_response,
    success_response, validation_error_response
)
from .models import Complaint, ComplaintStatus
from .damage_detection import detect_road_damage
from .repositories import ComplaintRepository
from .serializers import (
    AssignComplaintSerializer, ComplaintDetailSerializer,
    ComplaintListSerializer, CreateComplaintSerializer,
    LocationComplaintSerializer, StatusUpdateSerializer,
    UpdateComplaintSerializer,
)
from .services import ComplaintService

logger = logging.getLogger("smartsphere")


class ComplaintFilter(django_filters.FilterSet):
    status = django_filters.ChoiceFilter(choices=ComplaintStatus.choices)
    category = django_filters.CharFilter()
    severity = django_filters.NumberFilter()
    city = django_filters.CharFilter(lookup_expr="icontains")
    department = django_filters.UUIDFilter(field_name="department__id")
    is_duplicate = django_filters.BooleanFilter()
    date_from = django_filters.DateTimeFilter(field_name="created_at", lookup_expr="gte")
    date_to = django_filters.DateTimeFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model = Complaint
        fields = ["status", "category", "severity", "city", "department", "is_duplicate"]


class ComplaintViewSet(GenericViewSet):
    """
    Complaint management API.

    Endpoints:
      POST   /complaints/               — Submit new complaint
      GET    /complaints/               — List complaints (filtered)
      GET    /complaints/{id}/          — Get complaint detail
      PATCH  /complaints/{id}/          — Update complaint (owner only)
      DELETE /complaints/{id}/          — Soft delete (owner/authority)
      POST   /complaints/{id}/status/   — Update status (authority/moderator)
      POST   /complaints/{id}/assign/   — Assign to department (authority)
      POST   /complaints/{id}/upvote/   — Toggle upvote
      POST   /complaints/location/      — Set/update complaint location
      GET    /complaints/my/            — My complaints
      GET    /complaints/stats/         — Summary stats (authority)
    """

    permission_classes = [IsAuthenticated]
    pagination_class = StandardResultsPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ComplaintFilter
    search_fields = ["title", "description", "complaint_id", "address", "city"]
    ordering_fields = ["created_at", "severity", "upvotes", "views"]
    ordering = ["-created_at"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        queryset = ComplaintRepository.get_list_queryset()
        if self.request.user.role == "CITIZEN":
            return queryset.filter(submitted_by=self.request.user)
        return queryset

    # ── CREATE ─────────────────────────────────────────────────────────────────
    def create(self, request):
        serializer = CreateComplaintSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            complaint = ComplaintService.create_complaint(
                data=serializer.validated_data,
                submitted_by=request.user,
            )
        except Exception as e:
            logger.exception("Complaint creation failed")
            return error_response(str(e))

        return created_response(
            data=ComplaintDetailSerializer(complaint, context={"request": request}).data,
            message="Complaint submitted successfully",
        )

    # ── ROAD DAMAGE DETECTION (Roboflow proxy) ─────────────────────────────────
    @action(detail=False, methods=["post"], url_path="detect-damage")
    def detect_damage(self, request):
        """Run the Roboflow road-damage workflow on a captured photo.

        Best-effort: API failures return success with data=null so the client
        can still submit the report cleanly.
        """
        upload = request.FILES.get("image") or request.FILES.get("photo_1")
        raw = None
        if upload is not None:
            upload.seek(0)
            raw = upload.read()
        else:
            data_url = request.data.get("image") or request.data.get("image_base64")
            if isinstance(data_url, str) and data_url:
                try:
                    raw = base64.b64decode(re.sub(r"^data:image/[a-zA-Z0-9.+-]+;base64,", "", data_url))
                except Exception:
                    return error_response("Invalid base64 image data.")
        if not raw:
            return error_response("Send an image file or base64 image data.")
        if len(raw) > 8 * 1024 * 1024:
            return error_response("Image is too large for detection (max 8MB).")
        result = detect_road_damage(raw)
        return success_response(data=result, message="Detection complete" if result else "Detection unavailable")

    # ── LIST ───────────────────────────────────────────────────────────────────
    def list(self, request):
        qs = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(ComplaintListSerializer(page, many=True, context={"request": request}).data)
        return success_response(data=ComplaintListSerializer(qs, many=True, context={"request": request}).data)

    # ── RETRIEVE ───────────────────────────────────────────────────────────────
    def retrieve(self, request, pk=None):
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        if complaint.submitted_by != request.user and request.user.role == "CITIZEN":
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        ComplaintService.increment_views(pk)
        return success_response(data=ComplaintDetailSerializer(complaint, context={"request": request}).data)

    # ── UPDATE ─────────────────────────────────────────────────────────────────
    def partial_update(self, request, pk=None):
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        # Only owner or authority can update
        if complaint.submitted_by != request.user and request.user.role not in ("AUTHORITY", "SUPER_ADMIN", "MODERATOR"):
            return error_response("Permission denied", status_code=status.HTTP_403_FORBIDDEN)

        serializer = UpdateComplaintSerializer(data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        for field, value in serializer.validated_data.items():
            setattr(complaint, field, value)
        complaint.updated_by = request.user
        complaint.save()

        return success_response(data=ComplaintDetailSerializer(complaint, context={"request": request}).data, message="Updated")

    # ── SOFT DELETE ────────────────────────────────────────────────────────────
    def destroy(self, request, pk=None):
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        if complaint.submitted_by != request.user and request.user.role not in ("AUTHORITY", "SUPER_ADMIN"):
            return error_response("Permission denied", status_code=status.HTTP_403_FORBIDDEN)

        complaint.soft_delete()
        return no_content_response("Complaint deleted")

    # ── STATUS UPDATE ──────────────────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="status",
            permission_classes=[IsAuthenticated, IsModerator])
    def update_status(self, request, pk=None):
        """Transition complaint to a new status. Moderator+ only."""
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        serializer = StatusUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            updated = ComplaintService.update_status(
                complaint=complaint,
                new_status=serializer.validated_data["status"],
                changed_by=request.user,
                notes=serializer.validated_data.get("notes", ""),
            )
        except ValueError as e:
            return error_response(str(e))

        return success_response(data=ComplaintDetailSerializer(updated, context={"request": request}).data, message="Status updated")

    # ── ASSIGN ─────────────────────────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="assign",
            permission_classes=[IsAuthenticated, IsAuthority])
    def assign(self, request, pk=None):
        """Assign complaint to department/officer. Authority+ only."""
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        serializer = AssignComplaintSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            updated = ComplaintService.assign_complaint(
                complaint=complaint,
                department_id=str(data["department"]),
                assigned_to_id=str(data["assigned_to"]) if data.get("assigned_to") else None,
                changed_by=request.user,
            )
        except Exception as e:
            return error_response(str(e))

        return success_response(data=ComplaintDetailSerializer(updated, context={"request": request}).data, message="Complaint assigned")

    # ── UPVOTE ─────────────────────────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="upvote")
    def upvote(self, request, pk=None):
        """Toggle upvote on a complaint."""
        try:
            complaint = Complaint.objects.get(id=pk, is_deleted=False)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        result = ComplaintService.toggle_upvote(complaint, request.user)
        return success_response(data=result, message="Upvote toggled")

    # ── SET LOCATION ───────────────────────────────────────────────────────────
    @action(detail=False, methods=["post"], url_path="location")
    def set_location(self, request):
        """Update geo-coordinates for an existing complaint."""
        serializer = LocationComplaintSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        try:
            complaint = Complaint.objects.get(id=data["complaint_id"], is_deleted=False)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        if complaint.submitted_by != request.user and request.user.role not in ("AUTHORITY", "SUPER_ADMIN"):
            return error_response("Permission denied", status_code=status.HTTP_403_FORBIDDEN)

        complaint.latitude = data["latitude"]
        complaint.longitude = data["longitude"]
        complaint.save(update_fields=["latitude", "longitude", "updated_at"])

        return success_response(message="Location updated")

    # ── MY COMPLAINTS ──────────────────────────────────────────────────────────
    @action(detail=False, methods=["get"], url_path="my")
    def my_complaints(self, request):
        """Get current user's complaints."""
        qs = (
            Complaint.objects.select_related("department")
            .filter(submitted_by=request.user, is_deleted=False)
            .order_by("-created_at")
        )
        qs = self.filter_queryset(qs)
        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(ComplaintListSerializer(page, many=True, context={"request": request}).data)
        return success_response(data=ComplaintListSerializer(qs, many=True, context={"request": request}).data)

    # ── STATS ──────────────────────────────────────────────────────────────────
    @action(detail=False, methods=["get"], url_path="stats",
            permission_classes=[IsAuthenticated, IsModerator])
    def stats(self, request):
        """Complaint statistics summary. Moderator+ only."""
        from .repositories import ComplaintRepository
        status_data = list(ComplaintRepository.get_status_summary())
        category_data = list(ComplaintRepository.get_category_summary())
        return success_response(data={"by_status": status_data, "by_category": category_data})

    # ── WORKER ASSIGNMENT (STAFF) ──────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="assign-worker",
            permission_classes=[IsAuthenticated, IsModerator])
    def assign_worker(self, request, pk=None):
        """Assign a field worker with a deadline. Staff only."""
        from datetime import timedelta
        from django.utils import timezone
        from apps.users.models import User, UserRole
        from apps.users.staff_serializers import AssignWorkerSerializer
        from .operations import WorkerOperationsService

        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        serializer = AssignWorkerSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        data = serializer.validated_data

        try:
            worker = User.objects.select_related("worker_profile").get(
                id=data["worker_id"], role=UserRole.WORKER
            )
        except User.DoesNotExist:
            return error_response("Worker not found", status_code=status.HTTP_404_NOT_FOUND)

        deadline_at = data.get("deadline_at")
        if not deadline_at and data.get("estimated_hours"):
            deadline_at = timezone.now() + timedelta(hours=data["estimated_hours"])
        if not deadline_at and data.get("time_limit_minutes"):
            deadline_at = timezone.now() + timedelta(minutes=data["time_limit_minutes"])

        try:
            updated = WorkerOperationsService.assign_worker(
                complaint=complaint, worker=worker, deadline_at=deadline_at, changed_by=request.user,
            )
        except ValueError as exc:
            return error_response(str(exc))

        return success_response(
            data=ComplaintDetailSerializer(updated, context={"request": request}).data,
            message="Worker assigned",
        )

    # ── ADMIN VERIFICATION: APPROVE ────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="approve",
            permission_classes=[IsAuthenticated, IsModerator])
    def approve(self, request, pk=None):
        """Approve a worker submission → Resolved + rating + citizen notification."""
        from apps.users.staff_serializers import VerificationActionSerializer
        from .operations import WorkerOperationsService

        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        serializer = VerificationActionSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            updated, on_time = WorkerOperationsService.approve_completion(
                complaint=complaint, changed_by=request.user,
                notes=serializer.validated_data.get("notes", ""),
            )
        except ValueError as exc:
            return error_response(str(exc))

        return success_response(
            data={
                "complaint": ComplaintDetailSerializer(updated, context={"request": request}).data,
                "on_time": on_time,
            },
            message="Approved and marked Done. The citizen has been notified.",
        )

    # ── ADMIN VERIFICATION: REWORK ─────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="rework",
            permission_classes=[IsAuthenticated, IsModerator])
    def rework(self, request, pk=None):
        """Send a worker submission back for rework."""
        from apps.users.staff_serializers import VerificationActionSerializer
        from .operations import WorkerOperationsService

        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        serializer = VerificationActionSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            updated = WorkerOperationsService.request_rework(
                complaint=complaint, changed_by=request.user,
                notes=serializer.validated_data.get("notes", ""),
            )
        except ValueError as exc:
            return error_response(str(exc))

        return success_response(
            data=ComplaintDetailSerializer(updated, context={"request": request}).data,
            message="Rework requested. The worker has been notified.",
        )

    # ── WORKER REPORTS AWAITING VERIFICATION (STAFF) ───────────────────────────
    @action(detail=False, methods=["get"], url_path="worker-reports",
            permission_classes=[IsAuthenticated, IsModerator])
    def worker_reports(self, request):
        """Submissions awaiting admin verification, newest first."""
        qs = (
            ComplaintRepository.get_list_queryset()
            .filter(status=ComplaintStatus.PENDING_VERIFICATION)
            .order_by("-worker_completed_at")
        )
        return success_response(
            data=ComplaintDetailSerializer(qs, many=True, context={"request": request}).data
        )
