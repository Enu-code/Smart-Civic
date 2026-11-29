"""Fire-and-forget Celery dispatch.

Redis/Celery is optional for the core API: queuing a background task must never
block (or fail) an already-committed request when the broker is unavailable.
"""
import logging
import threading

logger = logging.getLogger("smartsphere")


def dispatch_task(task, *args, **kwargs) -> None:
    def run() -> None:
        try:
            task.delay(*args, **kwargs)
        except Exception:
            logger.warning(
                "Background task %s could not be queued (broker unavailable)",
                getattr(task, "name", task),
                exc_info=True,
            )

    threading.Thread(target=run, daemon=True, name="celery-dispatch").start()