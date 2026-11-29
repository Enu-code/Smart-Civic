"""Create the temporary, database-backed citizen account used by the dev autofill.

This command is deliberately unavailable unless Django DEBUG mode and an explicit
developer opt-in are both enabled. It never runs during application startup.
"""
import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.users.models import User, UserProfile, UserRole


class Command(BaseCommand):
    help = "Create/update the development-only CivicSense demo citizen in the configured database."

    def handle(self, *args, **options):
        enabled = os.environ.get("ENABLE_DEV_DEMO_LOGIN", "").strip().lower() in {"1", "true", "yes"}
        if not settings.DEBUG or not enabled:
            raise CommandError(
                "Demo account setup requires DEBUG=True and ENABLE_DEV_DEMO_LOGIN=true."
            )

        email = "demo-citizen@civicsense.local"
        phone = "+919876543210"
        password = "demo1234"
        if User.objects.exclude(email=email).filter(phone=phone).exists():
            raise CommandError("The demo phone number is already assigned to another account.")
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "phone": phone,
                "first_name": "Eshaan",
                "last_name": "Roy",
                "role": UserRole.CITIZEN,
                "is_active": True,
                "is_email_verified": True,
            },
        )

        if not created and (user.is_staff or user.is_superuser or user.role != UserRole.CITIZEN):
            raise CommandError("The demo email is already owned by a non-citizen account; refusing to modify it.")
        if not created and user.phone not in (None, phone):
            raise CommandError("The demo email is already associated with a different phone number.")

        user.phone = phone
        user.first_name = "Eshaan"
        user.last_name = "Roy"
        user.role = UserRole.CITIZEN
        user.is_active = True
        user.is_email_verified = True
        user.set_password(password)
        user.save()
        UserProfile.objects.get_or_create(user=user)

        self.stdout.write(self.style.SUCCESS(
            f"Development demo citizen {'created' if created else 'updated'} in the configured database."
        ))
