"""
Custom exception handler and error response utilities for SmartSphere.
"""
import logging
from django.http import Http404
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.exceptions import (
    AuthenticationFailed,
    NotAuthenticated,
    PermissionDenied as DRFPermissionDenied,
    ValidationError,
    NotFound,
    Throttled,
)
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("smartsphere")


def custom_exception_handler(exc, context):
    """
    Global DRF exception handler.
    Transforms all exceptions into the standard SmartSphere response envelope.
    """
    # Let DRF handle standard cases first
    response = drf_exception_handler(exc, context)

    request = context.get("request")
    view = context.get("view")

    if response is not None:
        error_data = {
            "success": False,
            "message": _get_error_message(exc),
            "data": None,
        }

        # Include field-level errors for validation failures
        if isinstance(exc, ValidationError):
            error_data["errors"] = response.data
            error_data["message"] = "Validation failed"

        response.data = error_data
        return response

    # Handle Django native exceptions
    if isinstance(exc, Http404):
        return Response(
            {"success": False, "message": "Resource not found", "data": None},
            status=status.HTTP_404_NOT_FOUND,
        )

    if isinstance(exc, PermissionDenied):
        return Response(
            {"success": False, "message": "Permission denied", "data": None},
            status=status.HTTP_403_FORBIDDEN,
        )

    if isinstance(exc, DjangoValidationError):
        return Response(
            {
                "success": False,
                "message": "Validation failed",
                "data": None,
                "errors": exc.message_dict if hasattr(exc, "message_dict") else {"detail": exc.messages},
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    # Unhandled exception → log and return 500
    logger.exception(
        "Unhandled exception in view %s: %s",
        view.__class__.__name__ if view else "unknown",
        str(exc),
        exc_info=True,
    )

    return Response(
        {"success": False, "message": "An internal server error occurred", "data": None},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


def _get_error_message(exc) -> str:
    """Extract a clean error message from the exception."""
    if isinstance(exc, NotAuthenticated):
        return "Authentication credentials were not provided"
    if isinstance(exc, AuthenticationFailed):
        return "Invalid authentication credentials"
    if isinstance(exc, DRFPermissionDenied):
        return "You do not have permission to perform this action"
    if isinstance(exc, NotFound):
        return "Resource not found"
    if isinstance(exc, Throttled):
        wait = exc.wait
        if wait:
            return f"Request throttled. Expected available in {int(wait)} seconds."
        return "Request throttled"
    if isinstance(exc, ValidationError):
        return "Validation failed"
    return str(exc)


def axes_lockout_response(request, credentials, *args, **kwargs):
    """Custom lockout response for django-axes brute force protection."""
    from rest_framework.response import Response as DRFResponse
    return DRFResponse(
        {
            "success": False,
            "message": "Account temporarily locked due to too many failed login attempts. Try again in 1 hour.",
            "data": None,
        },
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )
