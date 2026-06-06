import pytest
from apps.users.models import User, UserRole
from apps.complaints.models import Complaint

@pytest.mark.django_db
def test_user_creation():
    user = User.objects.create_user(email="test@example.com", password="password", first_name="Test", last_name="User")
    assert user.email == "test@example.com"
    assert user.role == UserRole.CITIZEN
    assert user.check_password("password")

@pytest.mark.django_db
def test_complaint_creation():
    user = User.objects.create_user(email="test@example.com", password="password", first_name="Test", last_name="User")
    complaint = Complaint.objects.create(
        title="Test Complaint",
        description="This is a test complaint",
        submitted_by=user,
        latitude=12.9716,
        longitude=77.5946
    )
    assert complaint.title == "Test Complaint"
    assert complaint.status == "SUBMITTED"
    assert complaint.complaint_id.startswith("SS")
