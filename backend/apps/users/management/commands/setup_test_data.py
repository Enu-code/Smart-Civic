import random
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.users.models import User, UserRole, UserProfile
from apps.departments.models import Department
from apps.complaints.models import Complaint, ComplaintCategory, ComplaintStatus, ComplaintSeverity

class Command(BaseCommand):
    help = "Seed database with test user, departments, and mock complaints for frontend integration"

    def handle(self, *args, **options):
        self.stdout.write("Setting up test data...")

        # 1. Create Test User
        email = "testuser@smartsphere.com"
        password = "password123"
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "first_name": "SmartSphere",
                "last_name": "Admin",
                "role": UserRole.SUPER_ADMIN,
                "is_active": True,
                "is_staff": True,
                "is_superuser": True,
                "is_email_verified": True,
            }
        )

        if created:
            user.set_password(password)
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Created superuser: {email} with password: {password}"))
        else:
            self.stdout.write(self.style.WARNING(f"Superuser already exists: {email}"))

        # Ensure UserProfile exists
        profile, profile_created = UserProfile.objects.get_or_create(user=user)
        if profile_created:
            profile.city = "Metropolis"
            profile.state = "Capital State"
            profile.pincode = "123456"
            profile.save()

        # 2. Create Departments
        departments_data = [
            {"name": "Municipal Corporation", "code": "MC", "department_type": Department.DepartmentType.MUNICIPAL, "description": "Responsible for waste, roads, and general urban infrastructure."},
            {"name": "Water Supply Board", "code": "WSB", "department_type": Department.DepartmentType.WATER, "description": "Responsible for clean water supply and drainage/leakage issues."},
            {"name": "Electricity Department", "code": "ED", "department_type": Department.DepartmentType.ELECTRICITY, "description": "Responsible for grid infrastructure, streetlights, and power issues."},
            {"name": "Transport Department", "code": "TD", "department_type": Department.DepartmentType.TRANSPORT, "description": "Responsible for traffic signs, public transport, and parking enforcement."},
            {"name": "Environment Department", "code": "EVD", "department_type": Department.DepartmentType.ENVIRONMENT, "description": "Responsible for environmental monitoring and pollution control."},
            {"name": "Police Department", "code": "PD", "department_type": Department.DepartmentType.POLICE, "description": "Responsible for noise pollution control, safety, and security."},
        ]

        departments = []
        for dept_info in departments_data:
            dept, dept_created = Department.objects.get_or_create(
                code=dept_info["code"],
                defaults=dept_info
            )
            departments.append(dept)
            if dept_created:
                self.stdout.write(f"Created department: {dept.name}")

        # 3. Create Mock Complaints (if none exist)
        existing_complaints = Complaint.objects.filter(is_deleted=False).count()
        if existing_complaints > 0:
            self.stdout.write(self.style.WARNING(f"Database already contains {existing_complaints} complaints. Skipping mock complaints seeding."))
            return

        mock_complaints_pool = [
            {
                "title": "Overflowing Garbage Bin on Main Street",
                "description": "The public garbage bin near the central square is overflowing and has not been cleared for three days. It's causing a terrible smell and attracting pests.",
                "category": ComplaintCategory.WASTE,
                "city": "Metropolis",
                "address": "456 Main St, Central Square",
                "severity": ComplaintSeverity.MEDIUM,
                "status": ComplaintStatus.SUBMITTED,
            },
            {
                "title": "Deep Pothole on Bypass Road Expressway",
                "description": "There is a massive pothole in the middle lane of the bypass road near exit 12. Multiple vehicles had to swerve dangerously to avoid it. Extremely hazardous at night.",
                "category": ComplaintCategory.POTHOLE,
                "city": "Metropolis",
                "address": "Bypass Road, near Exit 12",
                "severity": ComplaintSeverity.HIGH,
                "status": ComplaintStatus.ASSIGNED,
            },
            {
                "title": "Water Leakage from Main Supply Line",
                "description": "Clean drinking water is gushing out from a broken underground pipe on Elm Avenue. It has flooded the sidewalk and is wasting thousands of gallons of water.",
                "category": ComplaintCategory.WATER_LEAKAGE,
                "city": "Metropolis",
                "address": "789 Elm Avenue, opposite Central Park",
                "severity": ComplaintSeverity.HIGH,
                "status": ComplaintStatus.PROCESSING,
            },
            {
                "title": "Flickering Streetlight Near school",
                "description": "The streetlight directly opposite the primary school entrance has been flickering constantly and going dark. It makes the crossing very dark for kids in the evening.",
                "category": ComplaintCategory.STREETLIGHT,
                "city": "Metropolis",
                "address": "12 Oak Road, near St. Jude School",
                "severity": ComplaintSeverity.LOW,
                "status": ComplaintStatus.RESOLVED,
                "resolution_notes": "Replaced the faulty LED bulb and checked the wire connections. Streetlight is now fully operational.",
            },
            {
                "title": "Illegal Parking Blocking Fire Hydrant",
                "description": "A commercial truck is parked permanently right in front of the community center's fire hydrant. It has been there for over 24 hours.",
                "category": ComplaintCategory.PARKING,
                "city": "Metropolis",
                "address": "56 Pine St, Community Center Lane",
                "severity": ComplaintSeverity.MEDIUM,
                "status": ComplaintStatus.RESOLVED,
                "resolution_notes": "Issued a fine to the truck owner and had the vehicle towed to the local municipal parking lot.",
            },
            {
                "title": "Chemical Dumping in Local Stream",
                "description": "Observed a local garage dumping dirty engine oil and chemicals directly into the stream behind the industrial estate. Strong chemical odor.",
                "category": ComplaintCategory.ENVIRONMENT,
                "city": "Metropolis",
                "address": "Sector 4 Industrial Estate, behind Garage #3",
                "severity": ComplaintSeverity.CRITICAL,
                "status": ComplaintStatus.UNDER_REVIEW,
            },
            {
                "title": "Open Manhole on Sidewalk",
                "description": "An open manhole with no warning signs or barriers is present on the pedestrian sidewalk. It is extremely dangerous for pedestrians, especially visually impaired individuals.",
                "category": ComplaintCategory.SEWAGE,
                "city": "Metropolis",
                "address": "210 Broadway, next to the metro station exit",
                "severity": ComplaintSeverity.CRITICAL,
                "status": ComplaintStatus.ASSIGNED,
            },
            {
                "title": "Loud Construction Noise Late Night",
                "description": "The construction site at the commercial plaza has been operating heavy concrete mixers and drilling equipment past 11:30 PM, violating local noise regulations.",
                "category": ComplaintCategory.NOISE,
                "city": "Metropolis",
                "address": "Block C, Commercial Plaza Site",
                "severity": ComplaintSeverity.LOW,
                "status": ComplaintStatus.RESOLVED,
                "resolution_notes": "Dispatched patrol officers. Issued a warning to the site manager and halted operations. Further violation will lead to a fine.",
            },
            {
                "title": "Shopkeeper Encroachment on Pedestrian Footpath",
                "description": "Several grocery shop owners have extended their display stands and boxes completely blocking the footpath, forcing pedestrians to walk on the busy main road.",
                "category": ComplaintCategory.ENCROACHMENT,
                "city": "Metropolis",
                "address": "Market Road, Block B Shopping Arcade",
                "severity": ComplaintSeverity.MEDIUM,
                "status": ComplaintStatus.SUBMITTED,
            },
            {
                "title": "Broken Park Benches and Litter",
                "description": "Several benches in the neighborhood children's playground are broken with exposed metal nails. The grass is also littered with empty plastic bottles.",
                "category": ComplaintCategory.OTHER,
                "city": "Metropolis",
                "address": "Greenwood Neighborhood Park",
                "severity": ComplaintSeverity.LOW,
                "status": ComplaintStatus.RESOLVED,
                "resolution_notes": "Cleaned up the litter and repaired/repainted the damaged park benches.",
            },
        ]

        now = timezone.now()
        # Let's seed 15 complaints with random dates over the last 30 days
        for i in range(15):
            base_info = mock_complaints_pool[i % len(mock_complaints_pool)]
            days_ago = random.randint(1, 28)
            created_date = now - timedelta(days=days_ago, hours=random.randint(1, 23))

            # Select department based on category
            category_dept_map = {
                ComplaintCategory.WASTE: "MC",
                ComplaintCategory.POTHOLE: "MC",
                ComplaintCategory.WATER_LEAKAGE: "WSB",
                ComplaintCategory.STREETLIGHT: "ED",
                ComplaintCategory.PARKING: "TD",
                ComplaintCategory.ENVIRONMENT: "EVD",
                ComplaintCategory.SEWAGE: "WSB",
                ComplaintCategory.NOISE: "PD",
                ComplaintCategory.ENCROACHMENT: "MC",
                ComplaintCategory.OTHER: "MC"
            }
            dept_code = category_dept_map.get(base_info["category"], "MC")
            dept = next((d for d in departments if d.code == dept_code), departments[0])

            # Randomize some attributes slightly so it's not a direct copy
            title = base_info["title"]
            if i >= len(mock_complaints_pool):
                title = f"Report: {title} (Location {i})"

            complaint = Complaint(
                title=title,
                description=base_info["description"],
                category=base_info["category"],
                severity=base_info["severity"],
                status=base_info["status"],
                submitted_by=user,
                department=dept,
                city=base_info["city"],
                address=base_info["address"],
                latitude=40.7128 + random.uniform(-0.05, 0.05),
                longitude=-74.0060 + random.uniform(-0.05, 0.05),
                created_at=created_date,
                updated_at=created_date + timedelta(hours=random.randint(1, 24)),
                upvotes=random.randint(0, 50),
                views=random.randint(10, 200),
            )

            if complaint.status == ComplaintStatus.RESOLVED:
                complaint.resolution_notes = base_info.get("resolution_notes", "Resolved successfully.")
                complaint.resolved_at = created_date + timedelta(days=random.randint(1, 5))
                complaint.resolution_time_hours = (complaint.resolved_at - complaint.created_at).total_seconds() / 3600.0

            complaint.save()

            # Update auto-generated created_at field which gets overwritten by auto_now_add
            Complaint.objects.filter(id=complaint.id).update(created_at=created_date)

        self.stdout.write(self.style.SUCCESS("Successfully seeded mock complaints and test user data."))
