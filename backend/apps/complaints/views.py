"""
Complaints app ViewSet.
Full CRUD + status lifecycle + location + upvote endpoints.
"""
import logging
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
from .models import Complaint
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
    status = django_filters.ChoiceFilter(choices=Complaint.STATUS_CHOICES if hasattr(Complaint, 'STATUS_CHOICES') else [])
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
        return ComplaintRepository.get_list_queryset()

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
            data=ComplaintDetailSerializer(complaint).data,
            message="Complaint submitted successfully",
        )

    # ── LIST ───────────────────────────────────────────────────────────────────
    def list(self, request):
        qs = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(ComplaintListSerializer(page, many=True).data)
        return success_response(data=ComplaintListSerializer(qs, many=True).data)

    def paginate_queryset(self, queryset):
        paginator = StandardResultsPagination()
        paginator.request = self.request
        return paginator.paginate_queryset(queryset, self.request, view=self)

    def get_paginated_response(self, data):
        paginator = StandardResultsPagination()
        paginator.request = self.request
        return paginator.get_paginated_response(data)

    # ── RETRIEVE ───────────────────────────────────────────────────────────────
    def retrieve(self, request, pk=None):
        try:
            complaint = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Complaint not found", status_code=status.HTTP_404_NOT_FOUND)

        ComplaintService.increment_views(pk)
        return success_response(data=ComplaintDetailSerializer(complaint).data)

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

        return success_response(data=ComplaintDetailSerializer(complaint).data, message="Updated")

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

        return success_response(data=ComplaintDetailSerializer(updated).data, message="Status updated")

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

        return success_response(data=ComplaintDetailSerializer(updated).data, message="Complaint assigned")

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
            return self.get_paginated_response(ComplaintListSerializer(page, many=True).data)
        return success_response(data=ComplaintListSerializer(qs, many=True).data)

    # ── STATS ──────────────────────────────────────────────────────────────────
    @action(detail=False, methods=["get"], url_path="stats",
            permission_classes=[IsAuthenticated, IsModerator])
    def stats(self, request):
        """Complaint statistics summary. Moderator+ only."""
        from .repositories import ComplaintRepository
        status_data = list(ComplaintRepository.get_status_summary())
        category_data = list(ComplaintRepository.get_category_summary())
        return success_response(data={"by_status": status_data, "by_category": category_data})
