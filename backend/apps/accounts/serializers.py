import re

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .constants import BIO_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH, USERNAME_REGEX
from .models import AvatarUpload, Block, Companion, StandWith, UserSession

User = get_user_model()


class AvatarURLMixin:
    """
    Adds `avatar_url` (absolute URL) to any serializer that includes
    a User with an `avatar` ImageField.

    Why a mixin and not a field on each serializer:
      - The absolute URL requires `context['request']`, which not
        every call site provides. The mixin gracefully returns a
        relative URL if `request` is missing.
      - Multiple serializers need the same logic. Doing it here keeps
        the `avatar_url` shape consistent across every response.
    """

    def get_avatar_url(self, obj):
        if not obj.avatar:
            return None
        request = self.context.get('request')
        url = obj.avatar.url
        return request.build_absolute_uri(url) if request else url


class PublicUserSerializer(AvatarURLMixin, serializers.ModelSerializer):
    """
    What anyone sees of a public profile. No relationship counts.

    Used by:
      - `/api/accounts/profile/<username>/` (for non-private users)
      - `/api/accounts/search/`
      - `/api/accounts/me/stand-with/`
      - `/api/accounts/blocks/`
      - everywhere a nested user is returned (notifications etc.)

    Deliberately does NOT expose:
      - email, is_staff, is_active (private to the user)
      - counts of any relationship (no follower/stander counts)
    """
    is_private = serializers.BooleanField(source='is_profile_private', read_only=True)
    avatar_url = serializers.SerializerMethodField()

    is_private = serializers.BooleanField(source='is_profile_private', read_only=True)
    avatar_url = serializers.SerializerMethodField()
    standing_with = serializers.SerializerMethodField()
    companion_status = serializers.SerializerMethodField()


    class Meta:
        model = User
        fields = [
            'id', 'username', 'display_name', 'avatar_url', 'bio',
            'is_verified_admin', 'is_private',
            'standing_with', 'companion_status',
        ]

    def _viewer(self):
        req = self.context.get('request')
        return req.user if req and req.user.is_authenticated else None

    def get_standing_with(self, obj):
        v = self._viewer()
        if not v or str(v.id) == str(obj.id):
            return False
        # Batch prefetch could optimize this — see below
        return StandWith.objects.filter(stander=v, target=obj).exists()

    def get_companion_status(self, obj):
        v = self._viewer()
        if not v or str(v.id) == str(obj.id):
            return None
        row = Companion.objects.filter(initiator=v, recipient=obj).first() \
              or Companion.objects.filter(initiator=obj, recipient=v).first()
        if not row:
            return None
        return {
            'id': row.id,
            'status': row.status,
            'initiated_by_me': str(row.initiator_id) == str(v.id),
        }

    def get_bio(self, obj):
        # Never return bio for private profiles
        if obj.is_profile_private:
            return None
        return obj.bio


class PrivateUserSerializer(serializers.ModelSerializer):
    """
    Minimal payload returned when a stranger requests a private
    profile. It shows enough to confirm the account exists, but
    never enough to contact or track the user.

    Note: `is_private` is hardcoded to True — the serializer is only
    used when the profile *is* private, so returning the raw field
    would be equivalent but less explicit about the contract.
    """

    is_private = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'display_name', 'avatar_url', 'is_private']

    def get_is_private(self, obj):
        return True

    def get_avatar_url(self, obj):
        if not obj.avatar:
            return None
        request = self.context.get('request')
        return request.build_absolute_uri(obj.avatar.url) if request else obj.avatar.url


class ViewerAwareUserSerializer(PublicUserSerializer):
    """
    Adds relationship flags from the viewer's perspective.
    No follower counts. No audience signals.

    Used only by `PublicProfileView` when the profile belongs to
    someone other than the viewer. Each flag lets the UI decide
    which buttons to show without extra round-trips.

    The four flags:
      - standing_with   : True if the viewer has stand-with'd this user
      - companion_status: {id, status, initiated_by_me} or None
      - blocked_by_me   : True if the viewer has blocked this user
      - has_blocked_me  : True if this user has blocked the viewer
                          (lets the UI hide the follow/companion
                          buttons entirely — interacting would just
                          403)
    """
    
    standing_with = serializers.SerializerMethodField()
    companion_status = serializers.SerializerMethodField()
    blocked_by_me = serializers.SerializerMethodField()
    has_blocked_me = serializers.SerializerMethodField()

    class Meta(PublicUserSerializer.Meta):
        fields = PublicUserSerializer.Meta.fields + [
            'standing_with', 'companion_status', 'blocked_by_me', 'has_blocked_me',
        ]

    def _viewer(self):
        """
        Fetch the current viewer, or None for anonymous requests.
        Centralised here so each `get_*` method doesn't repeat the
        same two lines.
        """
        req = self.context.get('request')
        return req.user if req and req.user.is_authenticated else None

    def get_standing_with(self, obj):
        v = self._viewer()
        if not v:
            return False
        return StandWith.objects.filter(stander=v, target=obj).exists()

    def get_companion_status(self, obj):
        """
        Return the viewer's companion row against `obj`, if any.
        The row may be initiated by either party — the UI needs to
        know who initiated to render the right CTA ("Accept" vs
        "Pending" vs "Cancel").
        """
        v = self._viewer()
        if not v or v.id == obj.id:
            return None
        row = Companion.objects.filter(
            initiator=v, recipient=obj
        ).first() or Companion.objects.filter(
            initiator=obj, recipient=v
        ).first()
        if not row:
            return None
        return {
            'id': row.id,
            'status': row.status,
            'initiated_by_me': str(row.initiator_id) == str(v.id),
        }

    def get_blocked_by_me(self, obj):
        v = self._viewer()
        if not v:
            return False
        return Block.objects.filter(blocker=v, blocked=obj).exists()

    def get_has_blocked_me(self, obj):
        v = self._viewer()
        if not v:
            return False
        return Block.objects.filter(blocker=obj, blocked=v).exists()


class MeSerializer(AvatarURLMixin, serializers.ModelSerializer):
    """
    The authenticated user's own profile — the full picture.

    Read-only fields are those the user cannot change via PATCH:
      - email is mutable only through a dedicated email-change flow
      - is_verified_admin and is_staff are ops-controlled
      - date_joined/last_active/last_login are computed
      - pending_companion_requests_count is derived

    `full_name` is a computed property on User. Exposed here so the
    frontend doesn't have to reconstruct it.
    """
    full_name = serializers.CharField(read_only=True)
    avatar_url = serializers.SerializerMethodField()
    pending_companion_requests_count = serializers.SerializerMethodField()
    is_email_verified = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'email', 'username', 'display_name', 'full_name',
            'first_name', 'last_name', 'avatar_url', 'bio',
            'is_profile_private', 'is_verified_admin', 'is_staff',
            'accepts_companion_requests', 'is_email_verified',
            'pending_companion_requests_count',
            'date_joined', 'last_active', 'last_login',
        ]
        read_only_fields = [
            'id', 'email', 'full_name', 'is_verified_admin', 'is_staff',
            'date_joined', 'last_active', 'last_login',
            'pending_companion_requests_count', 'is_email_verified',
        ]

    def get_pending_companion_requests_count(self, obj):
        return Companion.objects.filter(recipient=obj, status='pending').count()

    def get_is_email_verified(self, obj):                      
        return obj.email_verified_at is not None


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['display_name', 'first_name', 'last_name', 'bio']

    def validate_display_name(self, value):
        if value and len(value) > DISPLAY_NAME_MAX_LENGTH:
            raise serializers.ValidationError(f'Max {DISPLAY_NAME_MAX_LENGTH} characters.')
        return value.strip()

    def validate_bio(self, value):
        if value and len(value) > BIO_MAX_LENGTH:
            raise serializers.ValidationError(f'Max {BIO_MAX_LENGTH} characters.')
        return value.strip()



class RelationshipUserSerializer(serializers.ModelSerializer):
    """
    User info for relationship lists.

    Same shape as PublicUserSerializer BUT `bio` is nulled when the
    profile is private and the viewer isn't the owner.
    
    This preserves the existing API contract while closing the
    privacy leak.
    """
    avatar_url = serializers.SerializerMethodField()
    is_private = serializers.BooleanField(source='is_profile_private', read_only=True)
    bio = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'display_name', 'avatar_url', 'bio',
                  'is_verified_admin', 'is_private']

    def get_bio(self, obj):
        if obj.is_profile_private:
            return None 
        return obj.bio

    def get_avatar_url(self, obj):
        if not obj.avatar:
            return None
        request = self.context.get("request")
        url = obj.avatar.url
        return request.build_absolute_uri(url) if request else url



class UsernameUpdateSerializer(serializers.Serializer):
    """
    Write payload for POST /api/accounts/me/username/.

    Validated separately from ProfileUpdateSerializer because:
      - a rename must be unique (needs its own query)
      - the character-set rule is stricter than display_name
      - the UI treats it as a discrete destructive-ish action
        with its own confirmation
    """
    username = serializers.CharField(max_length=30)
    username = serializers.CharField(max_length=30)

    def validate_username(self, value):
        value = value.strip()
        if not re.match(USERNAME_REGEX, value):
            raise serializers.ValidationError(
                'Username must be 3–30 characters: letters, numbers, underscores.'
            )
        qs = User.objects.filter(username__iexact=value)
        if self.context.get('user'):
            qs = qs.exclude(pk=self.context['user'].pk)
        if qs.exists():
            raise serializers.ValidationError('Username already taken.')
        return value


class AvatarUploadSerializer(serializers.Serializer):
    avatar = serializers.ImageField()

    def validate_avatar(self, value):
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError('Max file size is 5 MB.')
        return value


class CompanionControlSerializer(serializers.ModelSerializer):
    """
    Read payload for Companion endpoints.

    Only exposes what the two parties need:
      - id, status, initiated_by_me (for the CTA)
      - peer (the *other* user, resolved relative to the viewer)
      - timestamps

    Note: `initiated_by_me` is declared *after* the Meta class so it
    can be referenced in `fields` without a forward-reference issue.
    The `read_only_fields = fields` line makes the entire payload
    read-only — companions are mutated through dedicated endpoints,
    not PATCH.
    """
    peer = serializers.SerializerMethodField()

    class Meta:
        model = Companion
        fields = ['id', 'status', 'initiated_by_me', 'peer', 'created_at', 'responded_at']
        read_only_fields = fields

    initiated_by_me = serializers.SerializerMethodField()

    def get_initiated_by_me(self, obj):
        v = self.context.get('request').user
        return str(obj.initiator_id) == str(v.id)

    def get_peer(self, obj):
        v = self.context.get('request').user
        other = obj.recipient if str(obj.initiator_id) == str(v.id) else obj.initiator
        # Use MINIMAL serializer — no bio leakage
        return RelationshipUserSerializer(other, context=self.context).data


class StandWithItemSerializer(serializers.ModelSerializer):
    """
    Only the stander ever sees these. Never the target.

    The `target` is nested (PublicUserSerializer), so a stander can
    see the full public profile of who they stood with. The reverse
    (target seeing standers) is intentionally impossible — no
    endpoint exposes that direction.
    """
    target = RelationshipUserSerializer(read_only=True)

    class Meta:
        model = StandWith
        fields = ['id', 'target', 'created_at']


class BlockSerializer(serializers.ModelSerializer):
    """
    Read payload for GET /api/accounts/blocks/.
    Shows the blocked user as a PublicUserSerializer for the
    "unblock" list in Privacy settings.
    """
    blocked = RelationshipUserSerializer(read_only=True)

    class Meta:
        model = Block
        fields = ['id', 'blocked', 'created_at']


class SessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSession
        fields = ['id', 'ip', 'user_agent', 'device_type', 'location', 'is_active', 'created_at', 'ended_at']


class AvatarHistorySerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = AvatarUpload
        fields = ['id', 'url', 'size_bytes', 'width', 'height', 'is_current', 'created_at']

    def get_url(self, obj):
        if not obj.file:
            return None
        request = self.context.get('request')
        return request.build_absolute_uri(obj.file.url) if request else obj.file.url


class MinimalPublicUserSerializer(AvatarURLMixin, serializers.ModelSerializer):
    """
    Minimal user info for relationship lists.

    Used by Companion, Stand With, and Block serializers where
    the requester only needs to identify the other party to
    manage the relationship.

    Does NOT include:
      - bio (protected when profile is private)
      - any profile details beyond identity

    This is the privacy-safe alternative to PublicUserSerializer
    for relationship responses.
    """
    avatar_url = serializers.SerializerMethodField()
    is_private = serializers.BooleanField(source='is_profile_private', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'display_name', 'avatar_url', 'is_private']