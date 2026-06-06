"""
Standardized API response helpers for SmartSphere.

All API responses follow the format:
{
    "success": bool,
    "message": str,
    "data": dict | list | None,
    "errors": dict | None  (only on failure)
}
"""
from rest_framework.response import Response
from rest_framework import status


def success_response(
    data=None,
    message: str = "Success",
    status_code: int = status.HTTP_200_OK,
    meta: dict = None,
) -> Response:
    """
    Return a standardized success response.

    Args:
        data: The response payload (dict, list, or None).
        message: Human-readable success message.
        status_code: HTTP status code.
        meta: Optional metadata (pagination info, etc.).
    """
    payload = {
        "success": True,
        "message": message,
        "data": data,
    }
    if meta:
        payload["meta"] = meta
    return Response(payload, status=status_code)


def created_response(data=None, message: str = "Created successfully") -> Response:
    """Return HTTP 201 Created response."""
    return success_response(data=data, message=message, status_code=status.HTTP_201_CREATED)


def no_content_response(message: str = "Deleted successfully") -> Response:
    """Return HTTP 204 No Content response."""
    return Response(
        {"success": True, "message": message},
        status=status.HTTP_204_NO_CONTENT,
    )


def error_response(
    message: str = "An error occurred",
    errors: dict = None,
    status_code: int = status.HTTP_400_BAD_REQUEST,
) -> Response:
    """
    Return a standardized error response.

    Args:
        message: Human-readable error message.
        errors: Field-level error detail dictionary.
        status_code: HTTP status code.
    """
    payload = {
        "success": False,
        "message": message,
        "data": None,
    }
    if errors:
        payload["errors"] = errors
    return Response(payload, status=status_code)


def validation_error_response(errors: dict) -> Response:
    """Return a 400 response for serializer validation errors."""
    return error_response(
        message="Validation failed",
        errors=errors,
        status_code=status.HTTP_400_BAD_REQUEST,
    )


def not_found_response(message: str = "Resource not found") -> Response:
    """Return a 404 Not Found response."""
    return error_response(message=message, status_code=status.HTTP_404_NOT_FOUND)


def forbidden_response(message: str = "You do not have permission to perform this action") -> Response:
    """Return a 403 Forbidden response."""
    return error_response(message=message, status_code=status.HTTP_403_FORBIDDEN)


def unauthorized_response(message: str = "Authentication credentials were not provided") -> Response:
    """Return a 401 Unauthorized response."""
    return error_response(message=message, status_code=status.HTTP_401_UNAUTHORIZED)


def server_error_response(message: str = "Internal server error") -> Response:
    """Return a 500 Internal Server Error response."""
    return error_response(message=message, status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)
