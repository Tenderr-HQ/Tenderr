from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = 'Seed staging with test accounts and content'

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING(
            'Running on staging — creating test data'
        ))

        # Execute the script
        with open('scripts/seed_staging.py') as f:
            exec(f.read(), {'__name__': '__main__'})

        self.stdout.write(self.style.SUCCESS('Seed complete'))