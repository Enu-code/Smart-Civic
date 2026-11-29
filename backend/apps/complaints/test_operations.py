"""
End-to-end tests for the Staff & Worker Operations System.

Covers: admin list fix (no 500), unified staff login (admin + worker),
worker ID creation, profession auto-filter + dynamic +3 workload threshold +
rating sort, worker assignment with deadline, before/after photo verification,
admin approval with on-time rating, rework, and citizen completion notifications.
"""
import shutil
import tempfile
from datetime import timedelta
from io import BytesIO

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.complaints.models import Complaint, ComplaintStatus
from apps.notifications.models import CitizenNotification, Notification
from apps.users.models import User, UserRole, WorkerProfile

_MEDIA_ROOT = tempfile.mkdtemp(prefix="civicsense-ops-test-media-")


def image_upload(name="photo.png"):
    buffer = BytesIO()
    Image.new("RGB", (4, 4), color=(12, 59, 46)).save(buffer, format="PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


@override_settings(
    MEDIA_ROOT=_MEDIA_ROOT,
    CELERY_TASK_ALWAYS_EAGER=False,
    AXES_ENABLED=False,
    REST_FRAMEWORK={
        **settings.REST_FRAMEWORK,
        "DEFAULT_THROTTLE_CLASSES": [],
    },
)
class StaffOperationsFlowTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.citizen = User.objects.create_user(
            email="citizen@example.test", password="CitizenTest!82",
            first_name="Mina", last_name="Sen", phone="+919876543211", role=UserRole.CITIZEN,
        )
        cls.admin = User.objects.create_user(
            email="admin@example.test", password="AdminTest!82",
            first_name="Civic", last_name="Admin", phone="+919876543213", role=UserRole.SUPER_ADMIN,
        )

    def tearDown(self):
        super().tearDown()
        shutil.rmtree(_MEDIA_ROOT, ignore_errors=True)

    # ── helpers ────────────────────────────────────────────────────────────────
    def login(self, phone, password):
        response = self.client.post("/api/v1/auth/login/", {"identifier": phone, "password": password}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['data']['access']}")

    def staff_login(self, phone, password):
        return self.client.post("/api/v1/staff/login/", {"phone": phone, "password": password}, format="json")

    def create_worker(self, full_name, phone, profession, password="WorkerTest!82"):
        response = self.client.post("/api/v1/staff/workers/", {
            "full_name": full_name, "phone": phone, "password": password, "profession": profession,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data["data"]

    def create_complaint(self, title="Overflowing bin"):
        response = self.client.post("/api/v1/complaints/", {
            "title": title, "description": "Please fix this civic issue.",
            "category": "WASTE", "severity": 2,
            "latitude": 22.5726, "longitude": 88.3639, "address": "Kolkata",
            "images": [image_upload("before.png")],
        }, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data["data"]

    def assign(self, complaint_id, worker_id, **timing):
        response = self.client.post(
            f"/api/v1/complaints/{complaint_id}/assign-worker/",
            {"worker_id": worker_id, **timing}, format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return response.data["data"]

    def worker_complete(self, complaint_id, notes="Fixed and cleaned."):
        return self.client.post(
            f"/api/v1/worker/tasks/{complaint_id}/complete/",
            {"after_photo": image_upload("after.png"), "notes": notes}, format="multipart",
        )

    # ── 0. GPS precision regression (the "10 digits in total" bug) ────────────
    def test_full_precision_browser_gps_coordinates_are_accepted(self):
        self.login(self.citizen.phone, "CitizenTest!82")
        response = self.client.post("/api/v1/complaints/", {
            "title": "Raw GPS precision report",
            "description": "Submitted with full browser geolocation precision.",
            "category": "POTHOLE", "severity": 3,
            "latitude": "22.572646382947293", "longitude": "88.36389512345678",
            "address": "Kalyani",
        }, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        stored = Complaint.objects.get(id=response.data["data"]["id"])
        self.assertEqual(str(stored.latitude), "22.5726464")
        self.assertEqual(str(stored.longitude), "88.3638951")

        location_update = self.client.post("/api/v1/complaints/location/", {
            "complaint_id": str(stored.id),
            "latitude": -33.868819723456789, "longitude": 151.209295512345678,
        }, format="json")
        self.assertEqual(location_update.status_code, status.HTTP_200_OK, location_update.data)
        stored.refresh_from_db()
        self.assertEqual(str(stored.latitude), "-33.8688197")
        self.assertEqual(str(stored.longitude), "151.2092955")

    # ── 1. Admin list no longer 500s ───────────────────────────────────────────
    def test_admin_complaint_list_and_status_filter_return_200(self):
        self.login(self.citizen.phone, "CitizenTest!82")
        self.create_complaint()
        self.login(self.admin.phone, "AdminTest!82")
        listing = self.client.get("/api/v1/complaints/?page_size=100")
        self.assertEqual(listing.status_code, status.HTTP_200_OK, listing.data)
        self.assertEqual(len(listing.data["data"]), 1)
        filtered = self.client.get("/api/v1/complaints/?status=SUBMITTED")
        self.assertEqual(filtered.status_code, status.HTTP_200_OK, filtered.data)
        self.assertEqual(len(filtered.data["data"]), 1)
        analytics = self.client.get("/api/v1/analytics/overview/")
        self.assertEqual(analytics.status_code, status.HTTP_200_OK, analytics.data)

    # ── 1b. Under Review is freely toggleable (the "stuck status" bug) ────────
    def test_under_review_toggles_back_to_submitted_and_forward(self):
        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Toggleable review report")
        self.login(self.admin.phone, "AdminTest!82")
        complaint_id = report["id"]

        def set_status(next_status):
            response = self.client.post(
                f"/api/v1/complaints/{complaint_id}/status/",
                {"status": next_status, "notes": "Toggle test"}, format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            self.assertEqual(response.data["data"]["status"], next_status)

        set_status("UNDER_REVIEW")
        set_status("SUBMITTED")
        set_status("UNDER_REVIEW")
        set_status("PROCESSING")
        set_status("UNDER_REVIEW")
        set_status("RESOLVED")
        locked = self.client.post(
            f"/api/v1/complaints/{complaint_id}/status/",
            {"status": "SUBMITTED"}, format="json",
        )
        self.assertEqual(locked.status_code, status.HTTP_400_BAD_REQUEST, locked.data)

    # ── 2. Unified staff login ─────────────────────────────────────────────────
    def test_staff_login_routes_admin_and_worker_and_rejects_citizen(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Ramesh Das", "+919876543221", "Electrician")

        admin_login = self.staff_login(self.admin.phone, "AdminTest!82")
        self.assertEqual(admin_login.status_code, status.HTTP_200_OK, admin_login.data)
        self.assertEqual(admin_login.data["data"]["user"]["role"], "SUPER_ADMIN")
        self.assertTrue(admin_login.data["data"]["access"])

        worker_login = self.staff_login("+919876543221", "WorkerTest!82")
        self.assertEqual(worker_login.status_code, status.HTTP_200_OK, worker_login.data)
        payload = worker_login.data["data"]["user"]
        self.assertEqual(payload["role"], "WORKER")
        self.assertEqual(payload["full_name"], "Ramesh Das")
        self.assertEqual(payload["worker_profile"]["profession"], "Electrician")
        self.assertEqual(payload["worker_profile"]["rating_score"], 0.0)

        citizen_login = self.staff_login(self.citizen.phone, "CitizenTest!82")
        self.assertEqual(citizen_login.status_code, status.HTTP_401_UNAUTHORIZED)

        wrong_password = self.staff_login(worker["phone"], "WrongPassword!9")
        self.assertEqual(wrong_password.status_code, status.HTTP_401_UNAUTHORIZED)

    # ── 3. Worker ID creation ──────────────────────────────────────────────────
    def test_worker_creation_hashes_password_and_enforces_unique_phone(self):
        self.login(self.admin.phone, "AdminTest!82")
        data = self.create_worker("Suman Roy", "+91 98765 43222", "Plumber")
        stored = User.objects.get(id=data["id"])
        self.assertEqual(stored.role, UserRole.WORKER)
        self.assertEqual(stored.phone, "+919876543222")
        self.assertFalse(stored.password.startswith("WorkerTest"))
        self.assertTrue(stored.check_password("WorkerTest!82"))
        self.assertEqual(stored.worker_profile.profession, "Plumber")

        duplicate = self.client.post("/api/v1/staff/workers/", {
            "full_name": "Other Person", "phone": "+919876543222",
            "password": "WorkerTest!82", "profession": "Plumber",
        }, format="json")
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

        listing = self.client.get("/api/v1/staff/workers/")
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertEqual(listing.data["data"][0]["active_jobs_count"], 0)
        self.assertEqual(listing.data["data"][0]["rating_score"], 0.0)
        self.assertEqual(listing.data["data"][0]["on_time_completions"], 0)
        self.assertEqual(listing.data["data"][0]["total_completed"], 0)

        reset = self.client.patch(f"/api/v1/staff/workers/{data['id']}/", {
            "new_password": "ResetWorker!99", "is_available": False,
        }, format="json")
        self.assertEqual(reset.status_code, status.HTTP_200_OK, reset.data)
        stored.refresh_from_db()
        self.assertTrue(stored.check_password("ResetWorker!99"))
        self.assertFalse(stored.worker_profile.is_available)

    # ── 4. Profession filter + dynamic +3 threshold + rating sort ─────────────
    def test_eligible_workers_threshold_tiers_and_rating_sort(self):
        self.login(self.admin.phone, "AdminTest!82")
        plumber_a = self.create_worker("Suman Roy", "+919876543222", "Plumber")
        plumber_b = self.create_worker("Gopal Pal", "+919876543223", "Plumber")
        self.create_worker("Ramesh Das", "+919876543221", "Electrician")
        self.create_worker("Tapan Engineer", "+919876543224", "Engineer")

        # Prefix filter: "e" matches Electrician + Engineer, not Plumber.
        filtered = self.client.get("/api/v1/staff/workers/eligible/?q=e")
        self.assertEqual(filtered.status_code, status.HTTP_200_OK)
        professions = {worker["profession"] for worker in filtered.data["data"]["workers"]}
        self.assertEqual(professions, {"Electrician", "Engineer"})
        self.assertEqual(filtered.data["data"]["threshold"], 3)

        # "p" matches only plumbers.
        filtered = self.client.get("/api/v1/staff/workers/eligible/?q=p")
        self.assertEqual(len(filtered.data["data"]["workers"]), 2)

        self.login(self.citizen.phone, "CitizenTest!82")
        complaints = [self.create_complaint(f"Job {index}") for index in range(6)]

        self.login(self.admin.phone, "AdminTest!82")
        for index in range(3):
            self.assign(complaints[index]["id"], plumber_a["id"], estimated_hours=4)
            self.assign(complaints[index + 3]["id"], plumber_b["id"], estimated_hours=4)

        # Every plumber now has 3 jobs → threshold rises to 6, both still shown.
        tiered = self.client.get("/api/v1/staff/workers/eligible/?q=p")
        self.assertEqual(tiered.data["data"]["threshold"], 6)
        self.assertEqual(len(tiered.data["data"]["workers"]), 2)
        self.assertTrue(all(worker["active_jobs_count"] == 3 for worker in tiered.data["data"]["workers"]))

        # Rating sort: higher rating first regardless of creation order.
        WorkerProfile.objects.filter(user_id=plumber_b["id"]).update(rating_score=5.0, on_time_completions=5)
        ranked = self.client.get("/api/v1/staff/workers/eligible/?q=p")
        self.assertEqual(ranked.data["data"]["workers"][0]["full_name"], "Gopal Pal")

        # Fill both plumbers to 6 jobs → threshold rises to 9.
        self.login(self.citizen.phone, "CitizenTest!82")
        extra = [self.create_complaint(f"Extra {index}") for index in range(6)]
        self.login(self.admin.phone, "AdminTest!82")
        for index in range(3):
            self.assign(extra[index]["id"], plumber_a["id"], estimated_hours=4)
            self.assign(extra[index + 3]["id"], plumber_b["id"], estimated_hours=4)
        tiered = self.client.get("/api/v1/staff/workers/eligible/?q=p")
        self.assertEqual(tiered.data["data"]["threshold"], 9)

    # ── 5. Full verification loop: assign → complete → approve → notify ───────
    def test_assign_complete_approve_updates_rating_and_notifies_citizen(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Suman Roy", "+919876543222", "Plumber")

        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Leaking pipe")
        complaint_id = report["id"]

        self.login(self.admin.phone, "AdminTest!82")
        assigned = self.assign(complaint_id, worker["id"], estimated_hours=6)
        self.assertEqual(assigned["status"], "ASSIGNED")
        self.assertEqual(assigned["assigned_worker"]["full_name"], "Suman Roy")
        self.assertTrue(assigned["deadline_at"])
        self.assertTrue(Notification.objects.filter(user_id=worker["id"]).exists())

        # Worker sees the task with the citizen's before photo.
        self.login(worker["phone"], "WorkerTest!82")
        tasks = self.client.get("/api/v1/worker/tasks/")
        self.assertEqual(tasks.status_code, status.HTTP_200_OK)
        self.assertEqual(len(tasks.data["data"]), 1)
        task = tasks.data["data"][0]
        self.assertEqual(len(task["photos"]), 1)
        self.assertTrue(task["deadline_at"])

        # Completion without an after photo is rejected.
        missing_photo = self.client.post(f"/api/v1/worker/tasks/{complaint_id}/complete/", {"notes": "done"}, format="multipart")
        self.assertEqual(missing_photo.status_code, status.HTTP_400_BAD_REQUEST)

        completed = self.worker_complete(complaint_id)
        self.assertEqual(completed.status_code, status.HTTP_200_OK, completed.data)
        self.assertEqual(completed.data["data"]["status"], "PENDING_VERIFICATION")
        self.assertTrue(completed.data["data"]["after_photo_url"])

        # Admin verification queue shows before + after photos.
        self.login(self.admin.phone, "AdminTest!82")
        queue = self.client.get("/api/v1/complaints/worker-reports/")
        self.assertEqual(queue.status_code, status.HTTP_200_OK)
        self.assertEqual(len(queue.data["data"]), 1)
        entry = queue.data["data"][0]
        self.assertTrue(entry["photos"])
        self.assertTrue(entry["after_photo_url"])
        self.assertEqual(entry["assigned_worker"]["profession"], "Plumber")

        approved = self.client.post(f"/api/v1/complaints/{complaint_id}/approve/", {"notes": "Verified."}, format="json")
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        self.assertTrue(approved.data["data"]["on_time"])

        stored = Complaint.objects.get(id=complaint_id)
        self.assertEqual(stored.status, ComplaintStatus.RESOLVED)
        self.assertTrue(stored.completed_on_time)
        profile = WorkerProfile.objects.get(user_id=worker["id"])
        self.assertEqual(profile.total_completed, 1)
        self.assertEqual(profile.on_time_completions, 1)
        self.assertEqual(profile.rating_score, 1.0)

        # Citizen notification created and deliverable.
        self.assertTrue(CitizenNotification.objects.filter(citizen=self.citizen, complaint=stored).exists())
        self.login(self.citizen.phone, "CitizenTest!82")
        inbox = self.client.get("/api/v1/notifications/citizen/")
        self.assertEqual(inbox.status_code, status.HTTP_200_OK)
        self.assertEqual(inbox.data["data"]["unread_count"], 1)
        notification = inbox.data["data"]["notifications"][0]
        self.assertIn("marked Done", notification["message"])
        marked = self.client.post(f"/api/v1/notifications/citizen/{notification['id']}/read/")
        self.assertEqual(marked.status_code, status.HTTP_200_OK)
        inbox = self.client.get("/api/v1/notifications/citizen/")
        self.assertEqual(inbox.data["data"]["unread_count"], 0)

    # ── 6. Late completion earns reduced rating ────────────────────────────────
    def test_late_completion_adds_partial_rating(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Ramesh Das", "+919876543221", "Electrician")
        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Broken streetlight")
        self.login(self.admin.phone, "AdminTest!82")
        self.assign(report["id"], worker["id"], time_limit_minutes=60)
        Complaint.objects.filter(id=report["id"]).update(deadline_at=timezone.now() - timedelta(hours=1))

        self.login(worker["phone"], "WorkerTest!82")
        self.assertEqual(self.worker_complete(report["id"]).status_code, status.HTTP_200_OK)
        self.login(self.admin.phone, "AdminTest!82")
        approved = self.client.post(f"/api/v1/complaints/{report['id']}/approve/", {}, format="json")
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        self.assertFalse(approved.data["data"]["on_time"])
        profile = WorkerProfile.objects.get(user_id=worker["id"])
        self.assertEqual(profile.on_time_completions, 0)
        self.assertEqual(profile.total_completed, 1)
        self.assertEqual(profile.rating_score, 0.25)

    # ── 7. Rework loop ─────────────────────────────────────────────────────────
    def test_rework_sends_task_back_to_worker(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Suman Roy", "+919876543222", "Plumber")
        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Drain blockage")
        self.login(self.admin.phone, "AdminTest!82")
        self.assign(report["id"], worker["id"], estimated_hours=8)
        self.login(worker["phone"], "WorkerTest!82")
        self.worker_complete(report["id"])
        self.login(self.admin.phone, "AdminTest!82")
        rework = self.client.post(f"/api/v1/complaints/{report['id']}/rework/", {"notes": "Still blocked."}, format="json")
        self.assertEqual(rework.status_code, status.HTTP_200_OK, rework.data)
        stored = Complaint.objects.get(id=report["id"])
        self.assertEqual(stored.status, ComplaintStatus.ASSIGNED)
        self.assertEqual(stored.rework_count, 1)
        self.assertIsNone(stored.worker_completed_at)
        self.assertTrue(Notification.objects.filter(user_id=worker["id"], title="Rework requested").exists())
        self.assertFalse(CitizenNotification.objects.filter(complaint=stored).exists())

    # ── 8. Role guards ─────────────────────────────────────────────────────────
    def test_workers_and_citizens_cannot_access_staff_endpoints(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Suman Roy", "+919876543222", "Plumber")
        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Role guard check")

        self.login(worker["phone"], "WorkerTest!82")
        self.assertEqual(self.client.get("/api/v1/staff/workers/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(f"/api/v1/complaints/{report['id']}/approve/", {}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.login(self.citizen.phone, "CitizenTest!82")
        self.assertEqual(self.client.get("/api/v1/worker/tasks/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/v1/complaints/worker-reports/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(f"/api/v1/complaints/{report['id']}/assign-worker/", {"worker_id": worker["id"], "estimated_hours": 2}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    # ── 9. Worker deletion ─────────────────────────────────────────────────────
    def test_delete_worker_blocked_with_active_jobs_and_allowed_when_idle(self):
        self.login(self.admin.phone, "AdminTest!82")
        worker = self.create_worker("Temp Worker", "+919876543225", "Rajmistri")
        self.login(self.citizen.phone, "CitizenTest!82")
        report = self.create_complaint("Deletion guard")
        self.login(self.admin.phone, "AdminTest!82")
        self.assign(report["id"], worker["id"], estimated_hours=2)

        blocked = self.client.delete(f"/api/v1/staff/workers/{worker['id']}/")
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(User.objects.filter(id=worker["id"]).exists())

        self.login(worker["phone"], "WorkerTest!82")
        self.assertEqual(self.worker_complete(report["id"]).status_code, status.HTTP_200_OK)
        self.login(self.admin.phone, "AdminTest!82")
        approved = self.client.post(f"/api/v1/complaints/{report['id']}/approve/", {}, format="json")
        self.assertEqual(approved.status_code, status.HTTP_200_OK)

        deleted = self.client.delete(f"/api/v1/staff/workers/{worker['id']}/")
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(User.objects.filter(id=worker["id"]).exists())
        self.assertFalse(WorkerProfile.objects.filter(user_id=worker["id"]).exists())
        stored = Complaint.objects.get(id=report["id"])
        self.assertIsNone(stored.assigned_worker)
        self.assertEqual(stored.status, ComplaintStatus.RESOLVED)