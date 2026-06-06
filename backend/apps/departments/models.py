"""
Departments app models.
"""
import uuid
from django.db import models
from utils.models import BaseModel


class Department(BaseModel):
    """
    Government/civic department responsible for handling complaints.
    e.g. Municipal Corporation, Water Board, Electricity Department.
    """

    class DepartmentType(models.TextChoices):
        MUNICIPAL = "MUNICIPAL", "Municipal Corporation"
        WATER = "WATER", "Water Supply Board"
        ELECTRICITY = "ELECTRICITY", "Electricity Department"
        TRANSPORT = "TRANSPORT", "Transport Department"
        ENVIRONMENT = "ENVIRONMENT", "Environment Department"
        POLICE = "POLICE", "Police Department"
        OTHER = "OTHER", "Other"

    name = models.CharField(max_length=200, unique=True)
    code = models.CharField(max_length=20, unique=True, db_index=True)
    department_type = models.CharField(
        max_length=20, choices=DepartmentType.choices, default=DepartmentType.OTHER
    )
    description = models.TextField(blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=15, blank=True)
    head_name = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=100, default="")
    state = models.CharField(max_length=100, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    avg_resolution_days = models.FloatField(default=0.0)
    total_assigned = models.PositiveIntegerField(default=0)
    total_resolved = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "departments"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["department_type", "is_active"]),
            models.Index(fields=["city", "is_active"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"

    @property
    def resolution_rate(self) -> float:
        if self.total_assigned == 0:
            return 0.0
        return round((self.total_resolved / self.total_assigned) * 100, 2)
