"""
Staff & operations views.

Endpoints (mounted at /api/v1/staff/):
  POST /staff/login/            — Unified admin + worker phone/password login
  GET  /staff/workers/          — List worker accounts with live workload & rating
  POST /staff/workers/          — Admin creates a worker ID
  PATCH /staff/workers/{id}/    — Manage status / profession / reset password
  GET  /staff/workers/eligible/ — Assignment picker: +3 threshold + rating sort
  GET  /staff/workers/professions/ — Profession list for filters
"""
import logging

from django.contrib.auth.hashers import make_password
from django.db.models import Count, Q
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet

from utils.permissions import IsModerator
from utils.response import (
    created_response, error_response, no_content_response, success_response,
    validation_error_response,
)
from .models import User, UserRole, WorkerProfile
from .serializers import UserSerializer
from .services import AuthService
from .staff_serializers import (
    CreateWorkerSerializer, StaffLoginSerializer, WorkerSerializer,
    WorkerUpdateSerializer, normalize_phone,
)

logger = logging.getLogger("smartsphere")


class StaffLoginView(APIView):
    """
    Single entry point for staff: administrators land in /admin,
    workers land in the /worker portal. Citizens are rejected here.
    """

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = StaffLoginSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        identifier = serializer.validated_data["identifier"]
        if "@" in identifier:
            account = User.objects.filter(email__iexact=identifier).first()
        else:
            try:
                normalized = normalize_phone(identifier)
            except Exception:
                normalized = identifier
            account = (
                User.objects.filter(phone=normalized).first()
                or User.objects.filter(phone=identifier).first()
            )

        if account is None or account.role == UserRole.CITIZEN:
            return error_response(
                "No staff account matches these credentials. Citizens should use the citizen sign-in.",
                status_code=401,
            )

        try:
            tokens = AuthService.login_user(
                email=account.email,
                password=serializer.validated_data["password"],
                ip_address=request.META.get("REMOTE_ADDR", ""),
                user_agent=request.META.get("HTTP_USER_AGENT", ""),
                request=request,
            )
        except ValueError as exc:
            return error_response(str(exc), status_code=401)

        return success_response(
            data={**tokens, "user": UserSerializer(account).data},
            message="Staff login successful",
        )


class WorkerViewSet(GenericViewSet):
    """Admin-managed worker accounts (staff access only)."""

    permission_classes = [IsAuthenticated, IsModerator]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        from apps.complaints.operations import ACTIVE_JOB_STATUSES

        qs = (
            User.objects.filter(role=UserRole.WORKER)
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
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(phone__icontains=search)
                | Q(worker_profile__profession__icontains=search)
            )
        profession = (self.request.query_params.get("profession") or "").strip()
        if profession:
            qs = qs.filter(worker_profile__profession__iexact=profession)
        return qs.order_by(
            "-worker_profile__rating_score",
            "-worker_profile__on_time_completions",
            "active_jobs_count",
            "first_name",
        )

    def list(self, request):
        workers = self.get_queryset()
        return success_response(data=WorkerSerializer(workers, many=True).data)

    def create(self, request):
        serializer = CreateWorkerSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        first_name, _, last_name = data["full_name"].partition(" ")
        digits = "".join(character for character in data["phone"] if character.isdigit())
        email = f"worker.{digits}@workers.civicsense.local"

        user = User(
            email=email,
            phone=data["phone"],
            first_name=first_name,
            last_name=last_name or first_name,
            role=UserRole.WORKER,
            is_active=True,
            password=make_password(data["password"]),
        )
        user.save()
        WorkerProfile.objects.create(user=user, profession=data["profession"])
        user.refresh_from_db()
        user.active_jobs_count = 0

        logger.info("Worker account created: %s (%s)", user.phone, data["profession"])
        return created_response(
            data=WorkerSerializer(user).data,
            message="Worker ID created. Share the phone number and password with the staff member.",
        )

    def partial_update(self, request, pk=None):
        try:
            worker = User.objects.select_related("worker_profile").get(id=pk, role=UserRole.WORKER)
        except (User.DoesNotExist, ValueError):
            return error_response("Worker not found", status_code=404)

        serializer = WorkerUpdateSerializer(data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        data = serializer.validated_data

        if "is_active" in data:
            worker.is_active = data["is_active"]
            worker.save(update_fields=["is_active", "updated_at"])
        profile = worker.worker_profile
        profile_fields = []
        if "is_available" in data:
            profile.is_available = data["is_available"]
            profile_fields.append("is_available")
        if "profession" in data:
            profile.profession = data["profession"]
            profile_fields.append("profession")
        if profile_fields:
            profile.save(update_fields=profile_fields + ["updated_at"])
        if data.get("new_password"):
            worker.set_password(data["new_password"])
            worker.save(update_fields=["password", "updated_at"])

        worker.active_jobs_count = worker.worker_profile.active_jobs_count
        return success_response(data=WorkerSerializer(worker).data, message="Worker updated")

    def destroy(self, request, pk=None):
        """
        Delete a worker account. Blocked while the worker still holds active
        jobs; historical (resolved) reports keep their record with the worker
        reference cleared (SET_NULL).
        """
        from apps.complaints.models import Complaint
        from apps.complaints.operations import ACTIVE_JOB_STATUSES

        try:
            worker = User.objects.get(id=pk, role=UserRole.WORKER)
        except (User.DoesNotExist, ValueError):
            return error_response("Worker not found", status_code=404)

        active_jobs = Complaint.objects.filter(
            assigned_worker=worker, is_deleted=False, status__in=ACTIVE_JOB_STATUSES,
        ).count()
        if active_jobs:
            return error_response(
                f"This worker has {active_jobs} active job(s). Reassign or complete them before deleting the account."
            )

        name = worker.get_full_name()
        worker.delete()
        logger.info("Worker account deleted: %s", name)
        return no_content_response("Worker deleted")

    @action(detail=False, methods=["get"], url_path="eligible")
    def eligible(self, request):
        """
        Assignment picker pool: profession/name prefix filtering, dynamic +3
        workload threshold, highest-rating-first ordering.
        """
        from apps.complaints.operations import WorkerOperationsService

        query = (request.query_params.get("q") or "").strip()
        profession = (request.query_params.get("profession") or "").strip()
        workers, threshold = WorkerOperationsService.get_eligible_workers(query=query, profession=profession)
        return success_response(data={
            "workers": WorkerSerializer(workers, many=True).data,
            "threshold": threshold,
            "rating_policy": {"on_time": 1.0, "late": 0.25},
        })

    @action(detail=False, methods=["get"], url_path="professions")
    def professions(self, request):
        standard = [label for _, label in WorkerProfile.PROFESSION_CHOICES]
        custom = list(
            WorkerProfile.objects.exclude(profession__in=[value for value, _ in WorkerProfile.PROFESSION_CHOICES])
            .values_list("profession", flat=True)
            .distinct()
        )
        return success_response(data=standard + sorted(custom))