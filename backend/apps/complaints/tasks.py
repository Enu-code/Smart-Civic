"""Complaints app Celery tasks."""
import logging
from celery import shared_task

logger = logging.getLogger("smartsphere")


@shared_task(name="apps.complaints.tasks.run_ai_categorization", bind=True, max_retries=3)
def run_ai_categorization(self, complaint_id: str):
    """
    Async AI categorization for a new complaint.
    Runs text analysis to predict category and generate summary.
    """
    try:
        from apps.complaints.models import Complaint
        from apps.ai.services import TextAnalysisService

        complaint = Complaint.objects.get(id=complaint_id, is_deleted=False)

        result = TextAnalysisService.categorize_complaint(
            title=complaint.title,
            description=complaint.description,
        )

        complaint.ai_category = result.get("category")
        complaint.ai_summary = result.get("summary", "")
        complaint.ai_confidence_score = result.get("confidence", 0.0)
        complaint.save(update_fields=["ai_category", "ai_summary", "ai_confidence_score", "updated_at"])

        logger.info("AI categorization completed for %s → %s", complaint.complaint_id, complaint.ai_category)
        return {"complaint_id": complaint_id, "category": complaint.ai_category}

    except Exception as exc:
        logger.error("AI categorization failed for %s: %s", complaint_id, exc)
        raise self.retry(exc=exc, countdown=30)


@shared_task(name="apps.complaints.tasks.check_for_duplicates", bind=True, max_retries=2)
def check_for_duplicates(self, complaint_id: str):
    """
    Check if a newly submitted complaint is a duplicate.
    Uses coordinate proximity + description similarity.
    """
    try:
        from apps.complaints.models import Complaint
        from apps.ai.similarity import DuplicateDetectionService

        complaint = Complaint.objects.get(id=complaint_id, is_deleted=False)
        result = DuplicateDetectionService.find_duplicate(complaint)

        if result:
            complaint.is_duplicate = True
            complaint.duplicate_of = result["duplicate_of"]
            complaint.save(update_fields=["is_duplicate", "duplicate_of", "updated_at"])
            logger.info("Complaint %s marked as duplicate of %s", complaint.complaint_id, result["duplicate_of"].complaint_id)

        return {"is_duplicate": bool(result)}

    except Exception as exc:
        logger.error("Duplicate check failed for %s: %s", complaint_id, exc)
        raise self.retry(exc=exc, countdown=60)


@shared_task(name="apps.complaints.tasks.process_pending_ai_categorization", bind=True)
def process_pending_ai_categorization(self):
    """Periodic: process complaints that haven't been AI-categorized yet."""
    from apps.complaints.repositories import ComplaintRepository
    pending = ComplaintRepository.get_pending_ai_categorization(limit=50)
    count = 0
    for complaint in pending:
        run_ai_categorization.delay(str(complaint.id))
        count += 1
    logger.info("Queued %d complaints for AI categorization", count)
    return {"queued": count}
