import uuid
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone

from .constants import BIO_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH, USERNAME_REGEX
from .managers import UserManager


# Validator used by the `username` field below. Pulled out as a
# module-level constant so it can be reused in:
#   - the User model field itself
#   - the UsernameUpdateSerializer (validates renames)
#   - any form or admin class that accepts a username
# Keeping one validator means the rule ("3–30 chars, letters/numbers/
# underscores") can never drift between input paths.

username_validator = RegexValidator(
    regex=USERNAME_REGEX,
    message='Username must be 3–30 characters: letters, numbers, underscores.',
)


class User(AbstractBaseUser, PermissionsMixin):
    """
    The single user model for the entire platform.

    Inherits:
      - AbstractBaseUser : gives us password hashing, `last_login`,
                           and the USERNAME_FIELD mechanism.
      - PermissionsMixin : gives us `is_superuser`, `groups`,
                           `user_permissions`, and Django's permission
                           framework (used by the admin panel).

    Why a custom user model instead of Django's default `auth.User`:
      - Default is keyed on `username`; we key on `email`.
      - Default has no `display_name`, `avatar`, `is_profile_private`,
        or `is_verified_admin` — all required by the product.
      - A custom user model can only be introduced at the start of a
        project. Retrofitting it later is a well-known pain. So we did
        it from day one.

    The UUID primary key (instead of auto-incrementing integer) makes
    IDs unguessable — important because every user ID appears in URLs
    (`/api/accounts/<username>/…`, profile links, etc.).
    """

    # UUID PK: unguessable, safe to expose in URLs.
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # ---------------- Identity ----------------
    # Email is the login identifier (USERNAME_FIELD = 'email' below).
    # `db_index=True` is technically redundant because `unique=True`
    # creates an index — but it documents intent and matches the
    # explicit Meta.indexes list below.
    email = models.EmailField(unique=True, db_index=True)
    
    username = models.CharField(
        max_length=30, unique=True, validators=[username_validator], db_index=True,
    )
    display_name = models.CharField(max_length=DISPLAY_NAME_MAX_LENGTH, blank=True)
    first_name = models.CharField(max_length=60, blank=True)
    last_name = models.CharField(max_length=60, blank=True)

    # ---------------- Profile ----------------
    # Stored on the filesystem locally, Cloudinary in production
    # (configured via STORAGE_BACKEND in base.py). The path uses the
    # date so uploads don't all land in one directory after years of
    # use. `null=True` because a user can have no avatar; the
    # serializer falls back to a default mask icon.

    # Profile
    avatar = models.ImageField(upload_to='avatars/%Y/%m/', null=True, blank=True)
    bio = models.CharField(max_length=BIO_MAX_LENGTH, blank=True)

    # Privacy & roles
    # When True: the public profile returns a minimal payload and the
    # user is excluded from `/api/accounts/search/`. The
    # CanViewProfile permission (see permissions.py) reads this to
    # decide whether a stranger sees the full profile or the
    # PrivateUserSerializer stub.
    is_profile_private = models.BooleanField(default=False)
    is_verified_admin = models.BooleanField(default=False)

    email_verified_at = models.DateTimeField(
    null=True, blank=True,
    help_text='Set when the user clicks the verification link in their signup email.',
)

    # Companion controls
    # If False, other users cannot send Companion requests to this
    # person. Default True so the feature is discoverable; some users
    # will opt out after harassment or simply because they don't want
    # new connections.
    accepts_companion_requests = models.BooleanField(default=True)

    # Account status
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    # Audit
    date_joined = models.DateTimeField(default=timezone.now)
    # Populated on every successful login (see authentications/signals.py).
    # Used by the "New login from <IP>" email alert.
    last_login_ip = models.GenericIPAddressField(null=True, blank=True)
    # Updated by `touch_user_active()` in signals. Feeds "last seen"
    # indicators and eventually an inactivity-based deactivation notice.
    last_active = models.DateTimeField(null=True, blank=True)
    # Paired with last_login_ip so the login-alert email can show
    # "Chrome on Windows" or similar.
    last_user_agent = models.CharField(max_length=255, blank=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['username']

    class Meta:
        db_table = 'accounts_user'
        indexes = [
            models.Index(fields=['email']),
            models.Index(fields=['username']),
            models.Index(fields=['-date_joined']),
            models.Index(fields=['is_profile_private']),
            models.Index(fields=['-last_active'], name='accounts_user_last_active_idx'),
        ]

    def __str__(self):
        return f'{self.username} <{self.email}>'

    @property
    def full_name(self) -> str:
        name = f'{self.first_name} {self.last_name}'.strip()
        return name or self.display_name or self.username

    @property
    def is_private(self) -> bool:
        """
        Alias for `is_profile_private` with a shorter name. Serializers
        expose it under this name to keep the JSON field short. Kept
        as a property so it can never get out of sync with the
        underlying boolean.
        """
        return self.is_profile_private

    def can_be_viewed_by(self, viewer) -> bool:
        """
        Single source of truth for the "can this viewer see the full
        profile?" question. Called from:
          - PublicProfileView (see views.py)
          - posts.serializers.build_author_info
          - notifications.serializers (masked actors)

        Rules:
          - Public profiles → anyone (including anonymous) can view.
          - Private profiles → only the owner and staff.
          - Anonymous viewers (viewer=None or viewer.is_authenticated=False)
            never see a private profile in full.
        """
        if not self.is_profile_private:
            return True
        if not viewer or not getattr(viewer, 'is_authenticated', False):
            return False
        return viewer.id == self.id or viewer.is_staff

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.lower().strip()
        if self.username:
            self.username = self.username.strip()
        if not self.display_name:
            self.display_name = self.full_name[:DISPLAY_NAME_MAX_LENGTH]
        super().save(*args, **kwargs)


# Stand With — one-way, private bookmark of care.
# The stander sees it on their own list. The target NEVER sees it.
class StandWith(models.Model):
    """
    "I stand with this person." One-way, private to the stander.

    Why this exists instead of a Follow model:
      Follow creates an audience dynamic — the target sees their
      follower count grow, the follower expects a follow back, the
      feed becomes a popularity contest. On a mental health platform
      that dynamic is actively harmful. StandWith is a *private
      bookmark of care*: only the stander sees it, the target is
      never notified.

    Consequence: there is no "number of people who stand with me"
    counter exposed to the target. That is by design.
    """
    id = models.BigAutoField(primary_key=True)
    # The person doing the standing-with.
    stander = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='stand_with_set',
    )
    # The person being stood-with.
    target = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='stood_with_by_set',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_stand_with'
        # One stander can stand with a given target only once.
        # Toggling means delete + recreate, handled in the view.
        unique_together = ('stander', 'target')
        ordering = ['-created_at']
        indexes = [
            # "My stand-with list, newest first" — the only list query.
            models.Index(fields=['stander', '-created_at'], name='acc_sw_stander_idx'),
            models.Index(fields=['target', '-created_at'], name='acc_sw_target_idx'),
        ]

    def __str__(self):
        return f'{self.stander_id} ◆ {self.target_id}'


# Companion — mutual 1:1 connection. Requires accept.
# Two records per pair (A->B accepted AND B->A accepted) OR one
# symmetric row. Simpler + easier to reason: one row per pair with
# status. Direction tracked by `initiator`.
class Companion(models.Model):
    """
    A mutual, opt-in connection between two users.

    Modelled as a single row per ordered pair (initiator → recipient)
    with a status. Rules:
      - 'pending'  : initiator asked, recipient hasn't responded.
      - 'accepted' : both parties agreed. This is a real Companion.
      - 'declined' : recipient said no. The row stays so a third
                     request can be blocked until the initiator
                     cancels it (see CompanionCancelView).

    Why not two rows for a mutual relationship:
      - Two rows require both to exist and be in sync, which is
        error-prone.
      - A single row + status + initiator/recipient is the minimal
        representation. Mutual-ness is derived from 'accepted'.
    """
    STATUS = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('declined', 'Declined'),
    ]
    id = models.BigAutoField(primary_key=True)

    # Who sent the request.
    initiator = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='companion_initiated',
    )
    # Who received (and can accept/decline) the request.
    recipient = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='companion_received',
    )
    status = models.CharField(max_length=10, choices=STATUS, default='pending', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # Set when the recipient responds. Null while pending.
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'accounts_companion'
        # Can't have more than one row per ordered pair
        unique_together = ('initiator', 'recipient')
        indexes = [
            # "My incoming pending requests, newest first" —
            # powers the pending-companions badge and list.
            models.Index(fields=['recipient', 'status'], name='acc_cmp_rec_status_idx'),
            models.Index(fields=['initiator', 'status'], name='acc_cmp_ini_status_idx'),
        ]

    def __str__(self):
        return f'{self.initiator_id} ↔ {self.recipient_id} [{self.status}]'

    @staticmethod
    def pair_key(a_id, b_id):
        """
        Order-independent key for a pair of users. Two Companion
        rows (A→B and B→A) would produce the same key — useful for
        deduplicating at higher layers.

        Not used in the hot path; exposed for convenience.
        """
        return tuple(sorted([str(a_id), str(b_id)]))


# Block
class Block(models.Model):
    """
    One-way block. The blocker stops seeing the blocked user
    everywhere, and the blocked user's interactions with the blocker
    are silently refused.

    Blocking also cascades:
      - the blocked user's StandWith rows (in both directions)
        are removed via the `on_block` signal
      - any Companion row (pending or accepted) is removed
      - the blocked user disappears from the blocker's feed via
        `PostQuerySet.visible_to()`
    """
    id = models.BigAutoField(primary_key=True)
    blocker = models.ForeignKey(User, on_delete=models.CASCADE, related_name='blocking_set')
    blocked = models.ForeignKey(User, on_delete=models.CASCADE, related_name='blocked_by_set')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_block'
        # One user cannot block another twice — toggling deletes
        # and recreates. The view enforces the toggle semantics.
        unique_together = ('blocker', 'blocked')
        indexes = [models.Index(fields=['blocker', 'blocked'], name='acc_block_pair_idx')]

    def __str__(self):
        return f'{self.blocker_id} ⊘ {self.blocked_id}'


# Avatar history / audit
class AvatarUpload(models.Model):
    """
    Historical record of every avatar this user has uploaded.

    Why keep history:
      - If an avatar is used for abuse, moderators can review the
        series of images the user has set over time.
      - The current avatar file is on `User.avatar`; this table is
        the paper trail behind it.

    The `is_current` flag points to the active row; older rows are
    flipped to `is_current=False` when a new upload replaces them.
    Files are stored under `avatars/history/YYYY/MM/` so they don't
    collide with current avatars.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='avatar_uploads')
    file = models.ImageField(upload_to='avatars/history/%Y/%m/')
    # Original size (bytes) as uploaded — before any resizing.
    # Useful for analytics and for showing "you uploaded a 3 MB image,
    # we resized it to 256×256" in the UI.
    size_bytes = models.PositiveIntegerField(default=0)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    is_current = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_avatar_upload'
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', '-created_at'])]


class UserSession(models.Model):
    """
    Audit log of sessions. Populated at login (see
    authentications/signals.py — `touch_user_active`) and updated
    with `ended_at` at logout if a future change wants to record it.

    Why this exists separately from `last_login_ip` on User:
      - The user can have many sessions at once (phone, laptop, two
        browsers). One IP on User can't represent that.
      - This table is the "your active sessions" panel in Settings →
        Security.
      - Future: revoke individual sessions by setting `ended_at` and
        blacklisting the JWT.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sessions_audit')
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)
    device_type = models.CharField(max_length=20, blank=True)
    location = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    refresh_jti = models.CharField(
        max_length=255, blank=True, db_index=True,
        help_text='The JTI of the refresh token issued for this session.',
    )

    class Meta:
        db_table = 'accounts_user_session'
        ordering = ['-created_at']


class UserDeactivationLog(models.Model):
    """
    Records of account deactivation requests.

    Deactivation is a *soft* action: `User.is_active` is flipped to
    False, and a hard delete is scheduled 30 days out. This row is
    the audit of when and why.

    Why 30 days:
      - Users can change their mind. A password reset email is
        the practical way back in.
      - Gives moderators time to process any open reports that
        reference the account.
      - Aligns with GDPR's "reasonable period" guidance for data
        deletion requests.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='deactivation_logs')
    # Free-text reason. Not enforced as an enum — the user might
    # supply a nuanced reason, and moderators benefit from the
    # original phrasing.
    reason = models.CharField(max_length=255, blank=True)
    requested_ip = models.GenericIPAddressField(null=True, blank=True)
    # When the account will be hard-deleted by a future cron job.
    scheduled_deletion_at = models.DateTimeField()
    hard_deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounts_deactivation_log'
        ordering = ['-created_at']