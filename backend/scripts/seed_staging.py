"""
Seed staging with test accounts and sample content.

Run once on staging after first deploy:
    python manage.py shell < scripts/seed_staging.py

Or via Render shell:
    python manage.py shell
    >>> exec(open('scripts/seed_staging.py').read())

WARNING: only run on staging. This creates real DB records.
"""

from django.contrib.auth import get_user_model
from django.utils import timezone

User = get_user_model()

TEST_PASSWORD = 'Staging!Password123'

TEST_ACCOUNTS = [
    ('alice@staging.ornder.com', 'alice_staging', 'Alice Staging', True),
    ('bob@staging.ornder.com', 'bob_staging', 'Bob Staging', True),
    ('carol@staging.ornder.com', 'carol_staging', 'Carol Staging', False),
    ('moderator@staging.ornder.com', 'moderator_staging', 'Mod Staging', True),
]

print('=== Creating test accounts ===')

for email, username, display_name, verified in TEST_ACCOUNTS:
    user, created = User.objects.get_or_create(
        email=email,
        defaults={
            'username': username,
            'display_name': display_name,
            'is_active': True,
            'email_verified_at': timezone.now() if verified else None,
        },
    )
    if created:
        user.set_password(TEST_PASSWORD)
        if username == 'moderator_staging':
            user.is_staff = True
        user.save()
        print(f'  Created: {email} / {TEST_PASSWORD}')
    else:
        print(f'  Exists:  {email}')


# ── Seed sample content ────────────────────────────────────

print('\n=== Creating sample content ===')

alice = User.objects.get(email='alice@staging.ornder.com')
bob = User.objects.get(email='bob@staging.ornder.com')
mod = User.objects.get(email='moderator@staging.ornder.com')

from apps.posts.models import Post
from apps.communities.models import Community, CommunityPost, CommunityMembership

# Test posts
print('Creating sample posts...')

Post.objects.get_or_create(
    author=alice,
    content='Test post from Alice — public. This is a sample post created for testing.',
    defaults={
        'status': 'approved',
        'is_anonymous': False,
        'category': 'life',
        'intent': 'talk',
    },
)

Post.objects.get_or_create(
    author=bob,
    content='Test post from Bob — anonymous. This is a sample post created for testing.',
    defaults={
        'status': 'approved',
        'is_anonymous': True,
        'category': 'mental_wellbeing',
        'intent': 'vent',
    },
)

print('  Sample posts created')

# Test community
print('Creating test community...')

comm, created = Community.objects.get_or_create(
    slug='test-community',
    defaults={
        'name': 'Test Community',
        'description': 'A community for mobile testing. Not a real community.',
        'is_official': True,
    },
)

if created:
    print(f'  Created community: {comm.slug}')
else:
    print(f'  Exists community: {comm.slug}')

# Add Alice and moderator as admins
comm.admins.add(alice, mod)

# Make Alice and Bob members
for user in [alice, bob]:
    CommunityMembership.objects.get_or_create(
        user=user, community=comm,
        defaults={'role': 'member'},
    )

# Sample community post
CommunityPost.objects.get_or_create(
    community=comm,
    title='Welcome to Test Community',
    defaults={
        'author': alice,
        'is_admin_post': True,
        'is_pinned': True,
        'content': 'This is a test community for staging. Use it to test features.',
        'status': 'approved',
    },
)

print('\n=== Seed complete ===')
print(f'\nTest accounts:')
for email, username, _, verified in TEST_ACCOUNTS:
    status = 'VERIFIED' if verified else 'UNVERIFIED'
    print(f'  {email} / {TEST_PASSWORD} ({status})')
print('\nStaging URL: https://ornder-staging.onrender.com')