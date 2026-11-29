"""Create the temporary database-backed super-admin used by local demos.

This command requires both Django DEBUG mode and an explicit opt-in. It never
runs during application startup and should not be enabled in production.
"""
import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.users.models import User, UserProfile, UserRole


class Command(BaseCommand):
    help = "Create/update the development-only CivicSense demo administrator."

    def handle(self, *args, **options):
        enabled = os.environ.get("ENABLE_DEV_DEMO_ADMIN", "").strip().lower() in {"1", "true", "yes"}
        if not settings.DEBUG or not enabled:
            raise CommandError(
                "Demo admin setup requires DEBUG=True and ENABLE_DEV_DEMO_ADMIN=true."
            )

        email = "demo-admin@civicsense.local"
        phone = "+919876543213"
        password = "CivicAdmin!2026"
        if User.objects.exclude(email=email).filter(phone=phone).exists():
            raise CommandError("The demo admin phone number is already assigned to another account.")

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "phone": phone,
                "first_name": "Demo",
                "last_name": "Admin",
                "role": UserRole.SUPER_ADMIN,
                "is_active": True,
                "is_staff": True,
                "is_superuser": True,
                "is_email_verified": True,
            },
        )
        if not created and user.phone not in (None, phone):
            raise CommandError("The demo admin email is already associated with a different phone number.")
        if not created and user.role not in (UserRole.SUPER_ADMIN,):
            raise CommandError("The demo admin email belongs to another role; refusing to modify it.")

        user.phone = phone
        user.first_name = "Demo"
        user.last_name = "Admin"
        user.role = UserRole.SUPER_ADMIN
        user.is_active = True
        user.is_staff = True
        user.is_superuser = True
        user.is_email_verified = True
        user.set_password(password)
        user.save()
        UserProfile.objects.get_or_create(user=user)

        self.stdout.write(self.style.SUCCESS(
            f"Development demo administrator {'created' if created else 'updated'} in the configured database."
        ))
