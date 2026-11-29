"""End-to-end API contract checks using Django's isolated test database."""
import shutil
import tempfile
from io import BytesIO

from django.test import override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.complaints.models import Complaint, ComplaintAuditLog
from apps.users.models import User, UserRole


_MEDIA_ROOT = tempfile.mkdtemp(prefix="civicsense-test-media-")


@override_settings(MEDIA_ROOT=_MEDIA_ROOT, CELERY_TASK_ALWAYS_EAGER=False)
class CitizenReportApiFlowTests(APITestCase):
    def tearDown(self):
        super().tearDown()
        shutil.rmtree(_MEDIA_ROOT, ignore_errors=True)

    @staticmethod
    def image_upload(name):
        buffer = BytesIO()
        Image.new("RGB", (3, 3), color=(20, 80, 50)).save(buffer, format="PNG")
        from django.core.files.uploadedfile import SimpleUploadedFile
        return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")

    def test_signup_login_two_photos_voice_dashboard_map_and_admin_status(self):
        signup = self.client.post("/api/v1/auth/register/", {
            "email": "citizen@example.test",
            "first_name": "Mina",
            "last_name": "Sen",
            "phone": "+919876543211",
            "password": "CivicSenseTest!82",
            "confirm_password": "CivicSenseTest!82",
        }, format="json")
        self.assertEqual(signup.status_code, status.HTTP_201_CREATED, signup.data)
        self.assertTrue(User.objects.get(phone="+919876543211").check_password("CivicSenseTest!82"))

        duplicate = self.client.post("/api/v1/auth/register/", {
            "email": "another@example.test", "first_name": "Mina", "last_name": "Sen",
            "phone": "+91 98765 43211", "password": "CivicSenseTest!82",
            "confirm_password": "CivicSenseTest!82",
        }, format="json")
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

        login = self.client.post("/api/v1/auth/login/", {
            "identifier": "+919876543211", "password": "CivicSenseTest!82",
        }, format="json")
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['data']['access']}")

        report = self.client.post("/api/v1/complaints/", {
            "title": "Garbage issue",
            "description": "The public bin is overflowing. The Bengali voice note says the same.",
            "category": "WASTE", "severity": 2,
            "latitude": 22.5726, "longitude": 88.3639, "address": "Kolkata",
            "voice_language": "bn-IN", "voice_transcript": "রাস্তার পাশে আবর্জনা জমেছে",
            "voice_audio": self.audio_upload(),
            "images": [self.image_upload("photo-one.png"), self.image_upload("photo-two.png")],
        }, format="multipart")
        self.assertEqual(report.status_code, status.HTTP_201_CREATED, report.data)
        report_id = report.data["data"]["id"]
        stored = Complaint.objects.get(id=report_id)
        self.assertEqual(stored.submitted_by.phone, "+919876543211")
        self.assertEqual(stored.voice_language, "bn-IN")
        self.assertEqual(stored.voice_transcript, "রাস্তার পাশে আবর্জনা জমেছে")
        self.assertEqual(stored.attachments.count(), 2)
        self.assertTrue(report.data["data"]["voice_audio_url"])

        mine = self.client.get("/api/v1/reports/my/")
        self.assertEqual(mine.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mine.data["data"]), 1)
        self.assertEqual(len(mine.data["data"][0]["photos"]), 2)
        summary = self.client.get("/api/v1/dashboard/summary/")
        self.assertEqual(summary.data["data"], {"total": 1, "resolved": 0, "pending": 1})
        map_data = self.client.get("/api/v1/map/complaints/")
        self.assertEqual(len(map_data.data["data"]), 1)
        self.assertNotIn("submitted_by", map_data.data["data"][0])
        self.assertEqual(self.client.get("/api/v1/reports/admin/reports/").status_code, status.HTTP_403_FORBIDDEN)

        admin = User.objects.create_user(
            email="moderator@example.test", password="ModeratorTest!82",
            first_name="Civic", last_name="Moderator", phone="+919876543212", role=UserRole.MODERATOR,
        )
        admin_login = self.client.post("/api/v1/auth/login/", {
            "identifier": admin.phone, "password": "ModeratorTest!82",
        }, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['data']['access']}")
        changed = self.client.patch(f"/api/v1/reports/admin/reports/{report_id}/status/", {
            "status": "RESOLVED", "notes": "Verified in API integration test.",
        }, format="json")
        self.assertEqual(changed.status_code, status.HTTP_200_OK, changed.data)
        stored.refresh_from_db()
        self.assertEqual(stored.status, "RESOLVED")
        self.assertTrue(ComplaintAuditLog.objects.filter(complaint=stored, new_value="RESOLVED", changed_by=admin).exists())

    @staticmethod
    def audio_upload():
        from django.core.files.uploadedfile import SimpleUploadedFile
        return SimpleUploadedFile("voice-note.webm", b"test-browser-audio", content_type="audio/webm")
