"""Reports app views."""
from django.db.models import Count, Q
from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.permissions import IsModerator
from utils.pagination import StandardResultsPagination
from utils.response import error_response, success_response, validation_error_response
from apps.complaints.models import Complaint, ComplaintStatus
from apps.complaints.repositories import ComplaintRepository
from apps.complaints.serializers import ComplaintDetailSerializer, ComplaintListSerializer, StatusUpdateSerializer
from apps.complaints.services import ComplaintService
from apps.maps.views import ComplaintMapView
from .services import ReportService


class MyReportsView(APIView):
    """GET /api/v1/reports/my — only reports owned by the signed-in citizen."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Complaint.objects.filter(submitted_by=request.user, is_deleted=False).prefetch_related("attachments")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs.order_by("-created_at"), request)
        return paginator.get_paginated_response(ComplaintListSerializer(page, many=True, context={"request": request}).data)


class CitizenDashboardSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Complaint.objects.filter(submitted_by=request.user, is_deleted=False)
        return success_response(data={
            "total": qs.count(),
            "resolved": qs.filter(status=ComplaintStatus.RESOLVED).count(),
            "pending": qs.filter(status__in=[ComplaintStatus.SUBMITTED, ComplaintStatus.UNDER_REVIEW, ComplaintStatus.ASSIGNED, ComplaintStatus.PROCESSING]).count(),
        })


class AdminReportsView(APIView):
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        qs = ComplaintRepository.get_list_queryset()
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs.order_by("-created_at"), request)
        return paginator.get_paginated_response(ComplaintListSerializer(page, many=True, context={"request": request}).data)


class AdminReportDetailView(APIView):
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request, pk):
        try:
            report = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Report not found.", status_code=status.HTTP_404_NOT_FOUND)
        return success_response(data=ComplaintDetailSerializer(report, context={"request": request}).data)


class AdminReportStatusView(APIView):
    permission_classes = [IsAuthenticated, IsModerator]

    def patch(self, request, pk):
        try:
            report = ComplaintRepository.get_by_id(pk)
        except Complaint.DoesNotExist:
            return error_response("Report not found.", status_code=status.HTTP_404_NOT_FOUND)
        serializer = StatusUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            report = ComplaintService.update_status(
                report, serializer.validated_data["status"], request.user,
                serializer.validated_data.get("notes", ""),
            )
        except ValueError as exc:
            return error_response(str(exc))
        return success_response(data=ComplaintDetailSerializer(report, context={"request": request}).data, message="Report status updated.")


class AdminDashboardSummaryView(APIView):
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        qs = Complaint.objects.filter(is_deleted=False)
        totals = qs.aggregate(
            total=Count("id"),
            resolved=Count("id", filter=Q(status=ComplaintStatus.RESOLVED)),
            pending=Count("id", filter=Q(status__in=[ComplaintStatus.SUBMITTED, ComplaintStatus.UNDER_REVIEW, ComplaintStatus.ASSIGNED, ComplaintStatus.PROCESSING])),
        )
        return success_response(data=totals)


class AdminReportMapView(ComplaintMapView):
    permission_classes = [IsAuthenticated, IsModerator]

class ExportComplaintsView(APIView):
    """
    GET /reports/export/complaints
    Export complaints to CSV. Moderator+ only.
    """
    permission_classes = [IsAuthenticated, IsModerator]

    def get(self, request):
        filters = {
            "status": request.query_params.get("status"),
            "category": request.query_params.get("category"),
            "city": request.query_params.get("city"),
        }

        qs = ComplaintRepository.get_list_queryset(filters)
        csv_data = ReportService.generate_complaint_csv(qs)

        response = HttpResponse(csv_data, content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="complaints_export.csv"'
        return response
