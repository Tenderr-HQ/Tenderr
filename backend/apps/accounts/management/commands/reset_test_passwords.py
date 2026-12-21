"""
Management command: reset_test_passwords

Resets the passwords of test accounts (staging only) to a known
value so developers can always log in after a deploy.

WHY THIS EXISTS:
  The seed script uses `get_or_create` for users, which means
  `set_password` only runs on creation. If a user already exists
  from a previous seed (with an unknown password), the password
  is never reset. This command runs on every deploy and guarantees
  the documented test credentials work.

SAFETY:
  - Only runs when ENVIRONMENT is 'staging' (or explicitly forced
    via --force). Never runs on production.
  - Only touches accounts with emails ending in '@staging.ornder.com'
    by default — never modifies real user accounts.
  - Idempotent — safe to run any number of times.

USAGE:
  python manage.py reset_test_passwords
  python manage.py reset_test_passwords --force
  python manage.py reset_test_passwords --password "CustomPass123"
"""
import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

User = get_user_model()


# The canonical list of test accounts. Emails must match what
# the seed script creates.
TEST_ACCOUNTS = [
    ('alice@staging.ornder.com', True),      # verified
    ('bob@staging.ornder.com', True),         # verified
    ('carol@staging.ornder.com', False),       # unverified (for testing the gate)
    ('moderator@staging.ornder.com', True),    # verified + staff + superuser
]

DEFAULT_PASSWORD = 'Staging!Password123'

# Accounts that should be promoted to superuser on staging.
SUPERUSER_EMAILS = {
    'moderator@staging.ornder.com',
}


class Command(BaseCommand):
    help = (
        'Reset passwords for staging test accounts to a known value. '
        'Safe to run multiple times. Never runs on production unless --force is passed.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help=(
                'Run even if ENVIRONMENT is not "staging". '
                'DANGEROUS — only use if you know what you are doing.'
            ),
        )
        parser.add_argument(
            '--password',
            default=DEFAULT_PASSWORD,
            help=f'Password to set (default: {DEFAULT_PASSWORD})',
        )
        parser.add_argument(
            '--create-missing',
            action='store_true',
            default=True,
            help=(
                'Create accounts that do not exist. Default is True. '
                'Pass --no-create-missing to skip missing accounts.'
            ),
        )

    def handle(self, *args, **options):
        environment = os.environ.get('DJANGO_ENVIRONMENT', '').lower()

        # Safety check — only run on staging unless forced
        if environment != 'staging' and not options['force']:
            self.stdout.write(self.style.WARNING(
                f'Skipping: DJANGO_ENVIRONMENT is "{environment}", '
                f'not "staging". Pass --force to override.'
            ))
            return

        password = options['password']
        force = options['force']

        self.stdout.write(self.style.SUCCESS(
            f'Resetting test passwords (environment={environment}, '
            f'force={force})'
        ))

        reset_count = 0
        created_count = 0
        skipped_count = 0

        for email, verified in TEST_ACCOUNTS:
            user = User.objects.filter(email=email).first()

            if not user:
                # User doesn't exist — create it if --create-missing
                if options['create_missing']:
                    username = email.split('@')[0]
                    user = User.objects.create_user(
                        email=email,
                        username=username,
                        password=password,
                    )
                    user.display_name = username.replace('_', ' ').title()
                    user.is_active = True
                    if verified:
                        user.email_verified_at = timezone.now()
                    if email in SUPERUSER_EMAILS:
                        user.is_staff = True
                        user.is_superuser = True
                    user.save()
                    created_count += 1
                    self.stdout.write(self.style.SUCCESS(
                        f'  Created: {email} / {password}'
                    ))
                else:
                    skipped_count += 1
                    self.stdout.write(self.style.WARNING(
                        f'  Missing: {email} (skipped)'
                    ))
                continue

            # User exists — reset password + state
            user.set_password(password)
            user.is_active = True

            if verified:
                user.email_verified_at = timezone.now()
            else:
                user.email_verified_at = None

            # Ensure moderator is staff + superuser
            if email in SUPERUSER_EMAILS:
                user.is_staff = True
                user.is_superuser = True

            user.save()

            reset_count += 1
            self.stdout.write(self.style.SUCCESS(
                f'  Reset: {email} / {password} '
                f'({"verified" if verified else "unverified"})'
            ))

        self.stdout.write(self.style.SUCCESS(
            f'\nDone. Reset: {reset_count}, Created: {created_count}, '
            f'Skipped: {skipped_count}'
        ))