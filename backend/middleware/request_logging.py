"""
Request/response logging middleware for SmartSphere.

Logs: method, path, user, status, response time, request-id.
"""
import logging
import time
import uuid

logger = logging.getLogger("smartsphere")


class RequestLoggingMiddleware:
    """
    Middleware that logs every incoming request with:
    - A unique X-Request-ID header (generated if not present)
    - User identity (anonymous or user ID)
    - HTTP method and path
    - Response status code
    - Response time in milliseconds
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Assign or propagate request ID
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.request_id = request_id

        # Identify user
        user_id = "anonymous"
        if hasattr(request, "user") and request.user.is_authenticated:
            user_id = str(request.user.id)

        start_time = time.monotonic()

        # Process request
        response = self.get_response(request)

        duration_ms = round((time.monotonic() - start_time) * 1000, 2)

        logger.info(
            "[%s] %s %s | user=%s | status=%s | %.2fms",
            request_id,
            request.method,
            request.path,
            user_id,
            response.status_code,
            duration_ms,
        )

        # Add X-Request-ID to response headers
        response["X-Request-ID"] = request_id
        response["X-Response-Time-Ms"] = str(duration_ms)

        return response
