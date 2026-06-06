"""Departments app views."""
import django_filters
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from utils.permissions import IsAuthority, IsSuperAdmin
from utils.response import (
    created_response, success_response, no_content_response, validation_error_response
)
from .models import Department
from .serializers import DepartmentSerializer, DepartmentListSerializer


class DepartmentFilter(django_filters.FilterSet):
    city = django_filters.CharFilter(lookup_expr="icontains")
    state = django_filters.CharFilter(lookup_expr="icontains")
    department_type = django_filters.ChoiceFilter(choices=Department.DepartmentType.choices)
    is_active = django_filters.BooleanFilter()

    class Meta:
        model = Department
        fields = ["city", "state", "department_type", "is_active"]


class DepartmentViewSet(ModelViewSet):
    """
    CRUD for departments.
    - GET  (list/retrieve): Any authenticated user
    - POST/PATCH/DELETE: Authority+ only
    """

    queryset = Department.objects.filter(is_deleted=False, is_active=True)
    serializer_class = DepartmentSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = DepartmentFilter
    search_fields = ["name", "code", "city", "head_name"]
    ordering_fields = ["name", "total_assigned", "avg_resolution_days"]
    ordering = ["name"]

    def get_permissions(self):
        if self.action in ["create", "update", "partial_update", "destroy"]:
            return [IsAuthenticated(), IsAuthority()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action == "list":
            return DepartmentListSerializer
        return DepartmentSerializer

    def create(self, request, *args, **kwargs):
        serializer = DepartmentSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        dept = serializer.save()
        return created_response(data=DepartmentSerializer(dept).data, message="Department created")

    def destroy(self, request, *args, **kwargs):
        dept = self.get_object()
        dept.soft_delete()
        return no_content_response("Department deleted")

    def list(self, request, *args, **kwargs):
        qs = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(qs, many=True)
        return success_response(data=serializer.data)

    def retrieve(self, request, *args, **kwargs):
        dept = self.get_object()
        return success_response(data=DepartmentSerializer(dept).data)
