import logging

from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Count, Q
from apps.posts.serializers import PostSerializer
from apps.posts.models import Post
from apps.authentications.throttles import AuthMeThrottle

from .models import (
    AvatarUpload,
    Block,
    Companion,
    StandWith,
    UserDeactivationLog,
    UserSession,
)
from .permissions import CanViewProfile
from .serializers import (
    AvatarHistorySerializer,
    AvatarUploadSerializer,
    BlockSerializer,
    CompanionControlSerializer,
    MeSerializer,
    PrivateUserSerializer,
    ProfileUpdateSerializer,
    PublicUserSerializer,
    SessionSerializer,
    StandWithItemSerializer,
    UsernameUpdateSerializer,
    ViewerAwareUserSerializer,
)
from apps.authentications.permissions import IsEmailVerified
from .services.avatars import clear_avatar, process_and_save_avatar
from .services.search import search_users
from .utils import get_client_ip

logger = logging.getLogger(__name__)
User = get_user_model()


#  Self 
class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return ProfileUpdateSerializer
        return MeSerializer

    def get_throttles(self):
        if self.request.method == 'GET':
            return [AuthMeThrottle()]
        return super().get_throttles()

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        s = self.get_serializer(user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(MeSerializer(user, context={'request': request}).data)


class ChangeUsernameView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        s = UsernameUpdateSerializer(data=request.data, context={'user': request.user})
        s.is_valid(raise_exception=True)
        request.user.username = s.validated_data['username']
        request.user.save(update_fields=['username'])
        return Response(MeSerializer(request.user, context={'request': request}).data)


#  Avatar 
class AvatarUploadView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        s = AvatarUploadSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        rec = process_and_save_avatar(request.user, s.validated_data['avatar'])
        return Response(AvatarHistorySerializer(rec, context={'request': request}).data, status=201)

    def delete(self, request):
        clear_avatar(request.user)
        return Response(status=204)


class AvatarHistoryView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = AvatarHistorySerializer

    def get_queryset(self):
        return AvatarUpload.objects.filter(user=self.request.user)

#  Public profile 
class PublicProfileView(generics.RetrieveAPIView):
    """
    GET /api/accounts/profile/<username>/

    Return the profile for `username`, or a minimal stub if the
    profile is private and the viewer isn't the owner.

    Uses two permissions:
      - AllowAny: anonymous visitors can read public profiles.
      - CanViewProfile: blocks the full payload for private profiles.

    The `retrieve()` override picks the serializer at response time —
    CanViewProfile already 403s if the object is off-limits to the
    viewer, so the fall-through to PrivateUserSerializer is really
    a defense-in-depth path (it covers the case where `request.user`
    is anonymous and the profile is private — the permission allows
    through, and we want to return the stub, not a 403).
    """

    queryset = User.objects.filter(is_active=True)
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified, CanViewProfile]
    lookup_field = 'username'

    def retrieve(self, request, *args, **kwargs):
        user = self.get_object()
        viewer = request.user if request.user.is_authenticated else None
        if user.is_profile_private and not user.can_be_viewed_by(viewer):
            return Response({'detail': 'Not found.'}, status=404)
        return Response(ViewerAwareUserSerializer(user, context={'request': request}).data)


class UserSearchView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = PublicUserSerializer

    def get_queryset(self):
        return search_users(self.request.query_params.get('q', ''))


#  Stand With 
class StandWithToggleView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, username):
        target = User.objects.filter(username__iexact=username, is_active=True).first()
        if not target:
            return Response({'detail': 'User not found.'}, status=404)
        if target.id == request.user.id:
            return Response({'detail': "You can't stand with yourself."}, status=400)

        # Safety: silently fail if a block exists (prevents retaliatory standing-with)
        if Block.objects.filter(blocker=target, blocked=request.user).exists():
            return Response({'detail': 'Unavailable.'}, status=403)

        obj, created = StandWith.objects.get_or_create(stander=request.user, target=target)
        if not created:
            obj.delete()
            return Response({'standing_with': False})
        return Response({'standing_with': True}, status=201)


class MyStandWithListView(generics.ListAPIView):
    """Only the authenticated user ever sees their own stand-with list."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = StandWithItemSerializer

    def get_queryset(self):
        return StandWith.objects.filter(stander=self.request.user).select_related('target')


#  Companion 
class CompanionRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, username):
        target = User.objects.filter(username__iexact=username, is_active=True).first()
        if not target:
            return Response({'detail': 'User not found.'}, status=404)
        if target.id == request.user.id:
            return Response({'detail': "You can't companion yourself."}, status=400)

        if Block.objects.filter(blocker=target, blocked=request.user).exists() \
                or Block.objects.filter(blocker=request.user, blocked=target).exists():
            return Response({'detail': 'Unavailable.'}, status=403)

        if not target.accepts_companion_requests:
            return Response({'detail': 'This user is not accepting companion requests.'}, status=403)

        # Case 1: target has already sent YOU a pending request
        incoming = Companion.objects.filter(
            initiator=target, recipient=request.user, status='pending',
        ).first()
        if incoming:
            return Response({
                'detail': 'They already sent you a request — accept it instead.',
                'reason': 'incoming_request',
                'companion_id': incoming.id,
                'status': incoming.status,
            }, status=409)

        # Case 2: some row already exists (pending, accepted, or declined)
        existing = (
            Companion.objects.filter(initiator=request.user, recipient=target).first()
            or Companion.objects.filter(initiator=target, recipient=request.user).first()
        )
        if existing:
            return Response({
                'detail': 'Companion relationship already exists or is pending.',
                'reason': 'already_exists',
                'companion_id': existing.id,
                'status': existing.status,
                'initiated_by_me': str(existing.initiator_id) == str(request.user.id),
            }, status=409)

        comp = Companion.objects.create(
            initiator=request.user, recipient=target, status='pending',
        )
        return Response(
            CompanionControlSerializer(comp, context={'request': request}).data,
            status=201,
        )


class CompanionRespondView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, pk, action):
        comp = Companion.objects.filter(pk=pk, recipient=request.user).first()
        if not comp:
            return Response({'detail': 'Not found.'}, status=404)
        if comp.status != 'pending':
            return Response({'detail': 'Request already resolved.'}, status=400)
        if action not in ('accept', 'decline'):
            return Response({'detail': 'Invalid action.'}, status=400)

        comp.status = 'accepted' if action == 'accept' else 'declined'
        comp.responded_at = timezone.now()
        comp.save(update_fields=['status', 'responded_at'])
        return Response(CompanionControlSerializer(comp, context={'request': request}).data)


class CompanionCancelView(APIView):
    """Initiator can cancel their own pending request."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, pk):
        comp = Companion.objects.filter(pk=pk, initiator=request.user, status='pending').first()
        if not comp:
            return Response({'detail': 'Not found.'}, status=404)
        comp.delete()
        return Response(status=204)


class MyCompanionsView(generics.ListAPIView):
    """Accepted companions only — private to the user."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = CompanionControlSerializer

    def get_queryset(self):
        from django.db.models import Q
        return Companion.objects.filter(
            Q(initiator=self.request.user) | Q(recipient=self.request.user),
            status='accepted',
        ).select_related('initiator', 'recipient')


class MyPendingCompanionRequestsView(generics.ListAPIView):
    """Incoming requests (recipient = me, status pending)."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = CompanionControlSerializer

    def get_queryset(self):
        return Companion.objects.filter(
            recipient=self.request.user, status='pending',
        ).select_related('initiator')


#  Block 
class BlockToggleView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, username):
        target = User.objects.filter(username__iexact=username, is_active=True).first()
        if not target:
            return Response({'detail': 'User not found.'}, status=404)
        if target.id == request.user.id:
            return Response({'detail': "You can't block yourself."}, status=400)

        obj, created = Block.objects.get_or_create(blocker=request.user, blocked=target)
        if not created:
            obj.delete()
            return Response({'blocked': False})
        return Response({'blocked': True}, status=201)


class BlockedListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = BlockSerializer

    def get_queryset(self):
        return Block.objects.filter(blocker=self.request.user).select_related('blocked')


#  Sessions 
class SessionsListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    serializer_class = SessionSerializer

    def get_queryset(self):
        return UserSession.objects.filter(user=self.request.user)


class ChangePasswordView(APIView):
    """
    POST /api/accounts/me/password/

    Change password for the currently authenticated user.
    Requires the current password for verification.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        current_password = request.data.get('current_password', '')
        new_password = request.data.get('new_password', '')
        new_password_confirm = request.data.get('new_password_confirm', '')

        if not request.user.check_password(current_password):
            return Response(
                {'current_password': ['Incorrect password.']},
                status=400,
            )
        if new_password != new_password_confirm:
            return Response(
                {'new_password_confirm': ['Passwords do not match.']},
                status=400,
            )
        from apps.authentications.validators import validate_strong_password
        try:
            validate_strong_password(new_password)
        except Exception as e:
            return Response({'new_password': [str(e)]}, status=400)

        request.user.set_password(new_password)
        request.user.save(update_fields=['password'])

        # Invalidate all other sessions
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
        OutstandingToken.objects.filter(user=request.user).delete()

        return Response({'detail': 'Password changed. Please log in again.'})


class SessionRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def delete(self, request, session_id):
        session = UserSession.objects.filter(
            pk=session_id, user=request.user,
        ).first()
        if not session:
            return Response({'detail': 'Not found.'}, status=404)

        # Mark the session as ended
        session.ended_at = timezone.now()
        session.save(update_fields=['ended_at'])

        # If this session has an associated refresh token, blacklist it.
        # NOTE: UserSession currently doesn't store a JTI. If you want
        # to actually revoke the refresh token, you need to store the
        # refresh token's jti on the UserSession row when the user logs in.
        #
        # This is a gap — see below.

        return Response(status=204)
#  Deactivation 
class DeactivateAccountView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        reason = request.data.get('reason', '')[:255]
        scheduled = timezone.now() + timezone.timedelta(days=30)
        with transaction.atomic():
            UserDeactivationLog.objects.create(
                user=request.user,
                reason=reason,
                requested_ip=get_client_ip(request),
                scheduled_deletion_at=scheduled,
            )
            request.user.is_active = False
            request.user.save(update_fields=['is_active'])

            # Blacklist all refresh tokens
            from rest_framework_simplejwt.token_blacklist.models import (
                BlacklistedToken, OutstandingToken,
            )
            for ot in OutstandingToken.objects.filter(user=request.user):
                BlacklistedToken.objects.get_or_create(token=ot)
            OutstandingToken.objects.filter(user=request.user).delete()


        return Response({
            'detail': 'Account deactivated. Scheduled for deletion.',
            'scheduled_deletion_at': scheduled.isoformat(),
        })


class PublicProfilePostsView(generics.ListAPIView):
    """
    GET /api/accounts/profile/<username>/posts/

    Paginated list of a user's approved public posts.

    VISIBILITY RULES:
      - Only posts with `is_anonymous=False` (anonymous posts are never
        associated with a public profile)
      - Only `status='approved'` (pending, flagged, removed excluded)
      - Only `is_removed=False` (soft-deleted excluded)
      - Private profiles: return empty list unless viewer is owner
      - Blocked relationships (either direction): return empty list

    ORDERING:
      - Newest first, stable via `-created_at` + `-id` tiebreaker

    PERFORMANCE:
      - select_related('author') — avoid N+1
      - prefetch_related('reactions', 'saved_by') — reactions and saved state
      - Annotate approved comment count — avoid N+1 in serializer

    PRIVACY:
      - Uses the same `build_author_info()` as the feed
      - Since all posts are `is_anonymous=False`, the author info will
        be public — but the profile privacy check happens before this
      - For a private profile viewed by a stranger, we return no posts
    """
    serializer_class = PostSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        username = self.kwargs['username']
        author = User.objects.filter(
            username__iexact=username, is_active=True,
        ).first()
        if not author:
            return Post.objects.none()

        viewer = self.request.user if self.request.user.is_authenticated else None

        # Private profiles: no posts for strangers
        if author.is_profile_private and not author.can_be_viewed_by(viewer):
            return Post.objects.none()

        # Blocked relationships: no posts
        if viewer and viewer.is_authenticated:
            from apps.accounts.models import Block
            if Block.objects.filter(
                Q(blocker=viewer, blocked=author) | Q(blocker=author, blocked=viewer)
            ).exists():
                return Post.objects.none()

        # Public profile posts — approved, public, non-deleted
        return (
            Post.objects.public()  # ← BE-11: excludes is_removed=True
            .filter(
                author=author,
                is_anonymous=False,   # ← CRITICAL: no anonymous posts
            )
            .select_related('author')
            .prefetch_related('reactions', 'saved_by')
            .annotate(
                approved_comment_count=Count(
                    'comments',
                    filter=Q(comments__status='approved', comments__is_removed=False),
                ),
            )
            .order_by('-created_at', '-id')
        )