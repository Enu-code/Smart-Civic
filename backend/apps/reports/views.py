"""Reports app views."""
from django.http import HttpResponse
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.permissions import IsModerator
from apps.complaints.repositories import ComplaintRepository
from .services import ReportService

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
