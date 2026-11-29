"""
RBAC permission classes for SmartSphere.
Maps to roles: Citizen, Moderator, Authority, SuperAdmin.
"""
from rest_framework.permissions import BasePermission


class IsCitizen(BasePermission):
    """Allows access to citizens (role=CITIZEN)."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("CITIZEN", "MODERATOR", "AUTHORITY", "SUPER_ADMIN")
        )


class IsModerator(BasePermission):
    """Allows access to moderators and above."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("MODERATOR", "AUTHORITY", "SUPER_ADMIN")
        )


class IsAuthority(BasePermission):
    """Allows access to authority users and above."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("AUTHORITY", "SUPER_ADMIN")
        )


class IsSuperAdmin(BasePermission):
    """Allows access to super admins only."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "SUPER_ADMIN"
        )


class IsWorker(BasePermission):
    """Allows access to field workers (role=WORKER)."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "WORKER"
        )


class IsOwnerOrAuthority(BasePermission):
    """
    Object-level permission: allows access if the user owns the object
    or has authority/admin role.
    """

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role in ("AUTHORITY", "SUPER_ADMIN", "MODERATOR"):
            return True
        # Check ownership — object must have a `user` or `created_by` field
        owner = getattr(obj, "user", None) or getattr(obj, "created_by", None)
        return owner == request.user


class IsComplaintOwner(BasePermission):
    """Allows complaint owner or authority to access the complaint."""

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role in ("AUTHORITY", "SUPER_ADMIN", "MODERATOR"):
            return True
        return obj.submitted_by == request.user
