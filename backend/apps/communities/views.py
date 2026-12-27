"""
Views for the communities app.

Endpoint groups:
  1. Community list & detail
  2. Membership join/leave + my-memberships
  3. Community posts (list / create / delete)
  4. Discussions (list / create / close / detail)
  5. Discussion messages (list / create)

Business rules live in the views; the serializer only shapes data.
This split keeps the API surface predictable: you can trace every
rule back to a specific view method.
"""
import logging

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.views import APIView

from apps.communities.constants import (
    COMMUNITIES_PAGE_SIZE,
    COMMUNITY_POSTS_PAGE_SIZE,
    DISCUSSION_MESSAGES_PAGE_SIZE,
    DISCUSSIONS_PAGE_SIZE,
)
from apps.communities.models import (
    Community,
    CommunityMembership,
    CommunityPostComment,
    CommunityWarning,
    CommunityPost,
    Discussion,
    DiscussionMessage,
)
from apps.communities.permissions import (
    IsCommunityAdmin,
    IsMemberOfCommunity,
    IsAdminOrReadOnly,
    DiscussionIsOpen,
)
from apps.communities.serializers import (
    CommunityDetailSerializer,
    CommunityListSerializer,
    CommunityPostCreateSerializer,
    CommunityPostSerializer,
    CommunityPostCommentCreateSerializer,
    CommunityPostCommentSerializer,
    DiscussionCreateSerializer,
    DiscussionMessageCreateSerializer,
    DiscussionMessageSerializer,
    DiscussionSerializer,
    MembershipSerializer,
    HubSerializer,
    WarningSerializer,
)
from apps.communities.services import hub as hub_service
from apps.authentications.permissions import IsEmailVerified
from apps.communities.services.discussions import close_discussion
from apps.communities.services.membership import (
    assign_admin,
    assign_moderator,
    is_member,
    join_community,
    leave_community,
    issue_warning,
    remove_member,
    remove_moderator,
    suspend_member,
    unsuspend_member,
)
from apps.communities.services.moderation import approve_post, reject_post
from apps.communities.services.permissions import (
    can_post,
    is_admin,
    is_admin_or_moderator,
    is_moderator,
)

logger = logging.getLogger(__name__)


# Hub landing page

class CommunityHubView(APIView):
    """
    GET /api/communities/hub/

    The /communities landing page. Returns three sections:

      - random_posts         : 5 random approved posts/articles
                               from the last 7 days, across all
                               communities the viewer hasn't joined.
      - suggested_communities: 5 communities the viewer hasn't joined,
                               ordered by member count.
      - trending_articles    : 5 top-engagement articles from the
                               last 30 days.

    Anonymous viewers get the same sections with no joined/not-joined
    filtering.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get(self, request):
        random_posts = hub_service.get_hub_random_posts(viewer=request.user, limit=5)
        suggested = hub_service.get_suggested_communities(viewer=request.user, limit=5)
        trending = hub_service.get_trending_articles(viewer=request.user, limit=5)

        data = {
            'random_posts': CommunityPostSerializer(
                random_posts, many=True, context={'request': request},
            ).data,
            'suggested_communities': CommunityListSerializer(
                suggested, many=True, context={'request': request},
            ).data,
            'trending_articles': CommunityPostSerializer(
                trending, many=True, context={'request': request},
            ).data,
        }
        return Response(data)


# Community list & detail

class CommunityListView(generics.ListAPIView):
    """
    GET /api/communities/
    List all official communities with member/post counts.
    Annotated via `with_counts()` so the response is a single query.
    """
    serializer_class = CommunityListSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        return Community.objects.official().with_counts()

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.request.user.is_authenticated:
            ctx['membership_community_ids'] = set(
                CommunityMembership.objects.filter(
                    user=self.request.user,
                ).values_list('community_id', flat=True)
            )
        return ctx


class CommunityDetailView(generics.RetrieveAPIView):
    """
    GET /api/communities/<slug>/
    Detail view with admin roster.
    """
    serializer_class = CommunityDetailSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    lookup_field = 'slug'
    queryset = Community.objects.prefetch_related('admins', 'moderators')


# Membership
class JoinCommunityView(APIView):
    """
    POST /api/communities/<slug>/join/
    Idempotent — if already a member, returns 200 with `joined=True`.
    Creates a CommunityMembership row on first call.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        join_community(request.user, community)
        return Response({'joined': True}, status=status.HTTP_201_CREATED)


class LeaveCommunityView(APIView):
    """
    POST /api/communities/<slug>/leave/
    Deletes the membership. Idempotent — returns `left=False` if not a member.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        deleted = leave_community(request.user, community)
        return Response({'left': deleted})


class MyMembershipsView(generics.ListAPIView):
    """
    GET /api/communities/me/
    List all communities the current user has joined.
    """
    serializer_class = MembershipSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        return (
            CommunityMembership.objects
            .filter(user=self.request.user)
            .select_related('community')
            .order_by('-joined_at')
        )


# Community posts
class CommunityPostListView(generics.ListAPIView):
    """
    GET /api/communities/<slug>/posts/
    List visible (non-archived) posts in a community, pinned first.

    Approved content only for non-moderators. Moderators/admins see
    everything (pending, approved, rejected) for review.
    """
    serializer_class = CommunityPostSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]


    def get_queryset(self):
        community = get_object_or_404(Community, slug=self.kwargs['slug'])
        qs = community.posts.filter(is_archived=False).select_related('author', 'community')

        # Filter by kind (post vs article)
        kind = self.request.query_params.get('kind')
        if kind in ('post', 'article'):
            qs = qs.filter(kind=kind)

        # Non-moderators see approved only
        if not is_admin_or_moderator(self.request.user, community):
            qs = qs.filter(status='approved')

        return qs.order_by('-is_pinned', '-created_at')
 

class CommunityPostDetailView(generics.RetrieveAPIView):
    """
    GET /api/communities/posts/<post_id>/

    Single community post detail. Used by the frontend's
    /communities/posts/[id] page.

    Visibility:
      - Approved posts: visible to everyone.
      - Pending / rejected posts: visible ONLY to the author and
        community moderators/admins. Everyone else gets 404 (not
        403 — avoid leaking the existence of moderated content).
      - Archived posts (is_archived=True): visible only to the author
        and admins/moderators.
    """
    serializer_class = CommunityPostSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        return CommunityPost.objects.select_related(
            'author', 'community',
        ).prefetch_related('comments')

    def get_object(self):
        post = super().get_object()
        viewer = self.request.user if self.request.user.is_authenticated else None

        # Author and moderators/admins can always see the post —
        # even when pending, rejected, or archived.
        can_see_any_state = (
            viewer
            and viewer.is_authenticated
            and (
                post.author_id == viewer.id
                or is_admin_or_moderator(viewer, post.community)
            )
        )
        if can_see_any_state:
            return post

        # Everyone else — only approved, non-archived posts
        if post.is_archived or post.status != 'approved':
            raise Http404('Post not found.')
        return post

class CommunityPostCreateView(APIView):
    """
    POST /api/communities/<slug>/posts/
    Create a community post.

    Two modes:
      - Admin of the community     → `is_admin_post=True`, always public.
      - Regular member (any user)  → `is_admin_post=False`, honors `is_anonymous`.
                                      If media is attached, service forces public.

    Create a post or article. Members go through moderation
    (status='pending'). Admins and moderators are auto-approved.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)

        if not can_post(request.user, community):
            return Response(
                {'detail': 'You cannot post in this community.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = CommunityPostCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        is_admin_post = is_admin(request.user, community) or is_moderator(request.user, community)
        auto_approved = is_admin_or_moderator(request.user, community)

        post = CommunityPost.objects.create(
            community=community,
            author=request.user,
            kind=serializer.validated_data.get('kind', 'post'),
            title=serializer.validated_data.get('title', '') or '',
            content=serializer.validated_data['content'],
            media=serializer.validated_data.get('media'),
            media_type=serializer.validated_data.get('media_type', 'none'),
            is_anonymous=serializer.validated_data.get('is_anonymous', True),
            is_admin_post=is_admin_post,
            status='approved' if auto_approved else 'pending',
        )

        return Response(
            CommunityPostSerializer(post, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class CommunityPostDeleteView(APIView):
    """
    DELETE /api/communities/<slug>/posts/<post_id>/
    Soft-archive a post. Author or community admin only.
    Authors can delete their own posts. Admins can delete any post
    in their community.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def delete(self, request, slug, post_id):
        community = get_object_or_404(Community, slug=slug)
        post = get_object_or_404(CommunityPost, pk=post_id, community=community)

        if post.author_id != request.user.id and not is_admin(request.user, community):
            return Response(
                {'detail': 'You cannot delete this post.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        post.is_archived = True
        post.save(update_fields=['is_archived'])
        return Response(status=status.HTTP_204_NO_CONTENT)



# Discussions

class DiscussionListView(generics.ListAPIView):
    """
    GET /api/communities/<slug>/discussions/
    List all visible discussions in a community.
    Optional ?status=open|closed filter.
    """
    serializer_class = DiscussionSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        community = get_object_or_404(Community, slug=self.kwargs['slug'])
        qs = community.discussions.visible().select_related('admin', 'community')
        status_filter = self.request.query_params.get('status')
        if status_filter == 'open':
            qs = qs.filter(status='open')
        elif status_filter == 'closed':
            qs = qs.filter(status='closed')
        return qs.order_by('-created_at')



class CommunityPostPinView(APIView):
    """
    POST /api/communities/<slug>/posts/<post_id>/pin/

    Toggle the pinned state. Admin-only.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug, post_id):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin(request.user, community):
            return Response(
                {'detail': 'Only admins can pin posts.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        post = get_object_or_404(CommunityPost, pk=post_id, community=community)
        post.is_pinned = not post.is_pinned
        post.save(update_fields=['is_pinned'])
        return Response(
            CommunityPostSerializer(post, context={'request': request}).data
        )


# Post comments
class CommunityPostCommentListView(generics.ListAPIView):
    serializer_class = CommunityPostCommentSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        post = get_object_or_404(
            CommunityPost, pk=self.kwargs['post_id'], status='approved',
        )
        return (
            post.comments
            .filter(is_removed=False, parent__isnull=True)
            .select_related('author', 'post')
            .order_by('created_at')
        )


class CommunityPostCommentCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(CommunityPost, pk=post_id, status='approved')

        serializer = CommunityPostCommentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        parent_id = serializer.validated_data.get('parent')
        parent = None
        if parent_id:
            parent = CommunityPostComment.objects.filter(
                pk=parent_id, post=post, is_removed=False,
            ).first()
            if not parent:
                return Response({'detail': 'Parent comment not found.'}, status=400)
            if parent.parent_id is not None:
                return Response(
                    {'detail': 'Replies are one level deep only.'}, status=400,
                )

        comment = CommunityPostComment.objects.create(
            post=post,
            author=request.user,
            parent=parent,
            content=serializer.validated_data['content'],
            is_anonymous=serializer.validated_data.get('is_anonymous', True),
        )
        return Response(
            CommunityPostCommentSerializer(comment, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class CommunityPostCommentRemoveView(APIView):
    """
    POST /api/communities/posts/comments/<comment_id>/remove/

    Remove a comment. Authors can remove their own; moderators and
    admins can remove any.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, comment_id):
        comment = get_object_or_404(CommunityPostComment, pk=comment_id)
        community = comment.post.community

        can_remove = (
            comment.author_id == request.user.id
            or is_admin_or_moderator(request.user, community)
        )
        if not can_remove:
            return Response({'detail': 'Forbidden.'}, status=403)

        reason = request.data.get('reason', '')[:255]
        comment.is_removed = True
        comment.removed_by = request.user
        comment.removed_reason = reason
        comment.save(update_fields=['is_removed', 'removed_by', 'removed_reason'])
        return Response(status=204)


# 6. Moderator actions
class CommunityPostApproveView(APIView):
    """POST /api/communities/posts/<post_id>/approve/ — moderator only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(CommunityPost, pk=post_id)
        if not is_admin_or_moderator(request.user, post.community):
            return Response({'detail': 'Forbidden.'}, status=403)

        was_pending = post.status == 'pending'

        with transaction.atomic():
            approve_post(post=post, moderator=request.user)

            # Only notify on state transition — pending → approved.
            # Repeated approvals of an already-approved post are
            # no-ops and should not notify.
            if was_pending:
                from apps.notifications.services.create import notify_moderation_action
                notify_moderation_action(
                    user=post.author,
                    title='Your post was approved',
                    body='Your community post is now visible.',
                    link=f'/communities/posts/{post.id}/',
                )

        return Response(
            CommunityPostSerializer(post, context={'request': request}).data
        )


class CommunityPostRejectView(APIView):
    """POST /api/communities/posts/<post_id>/reject/ — moderator only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(CommunityPost, pk=post_id)
        if not is_admin_or_moderator(request.user, post.community):
            return Response({'detail': 'Forbidden.'}, status=403)

        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'Reason is required.'}, status=400)

        was_pending = post.status == 'pending'

        with transaction.atomic():
            reject_post(post=post, moderator=request.user, reason=reason)

            if was_pending:
                from apps.notifications.services.create import notify_moderation_action
                notify_moderation_action(
                    user=post.author,
                    title='Your post was not approved',
                    body=f'Reason: {reason}',
                    link=f'/communities/posts/{post.id}/',
                )

        return Response(
            CommunityPostSerializer(post, context={'request': request}).data
        )

class DiscussionCreateView(APIView):
    """
    POST /api/communities/<slug>/discussions/
    Admins only. Creates a discussion with a mandatory close_at timer.

    Business rule: only community admins can create discussions.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        if not community.admins.filter(id=request.user.id).exists():
            return Response(
                {'detail': 'Only community admins can create discussions.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = DiscussionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            discussion = Discussion.objects.create(
                community=community,
                admin=request.user,
                title=serializer.validated_data['title'],
                description=serializer.validated_data['description'],
                is_sensitive=serializer.validated_data.get('is_sensitive', False),
                close_at=serializer.validated_data['close_at'],
                status='open',
            )
        return Response(
            DiscussionSerializer(discussion, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class DiscussionDetailView(generics.RetrieveAPIView):
    """
    GET /api/communities/discussions/<id>/
    Retrieve a discussion. Sensitive discussions return the full body —
    the frontend is responsible for the blur/click gate.
    """
    serializer_class = DiscussionSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]
    queryset = Discussion.objects.visible().select_related('admin', 'community')


class DiscussionCloseView(APIView):
    """
    POST /api/communities/discussions/<id>/close/
    Admins can close early. The Celery task also closes when the timer
    expires, but this lets admins react to heated threads in real time.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, pk):
        discussion = get_object_or_404(Discussion, pk=pk)
        community = discussion.community
        if not community.admins.filter(id=request.user.id).exists():
            return Response(
                {'detail': 'Only community admins can close this discussion.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        close_discussion(discussion)
        return Response(
            DiscussionSerializer(discussion, context={'request': request}).data,
        )


# Discussion messages

class DiscussionMessageListView(generics.ListAPIView):
    """
    GET /api/communities/discussions/<id>/messages/
    List messages chronologically. Works for open AND closed discussions —
    users can always read history.
    """
    serializer_class = DiscussionMessageSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        discussion = get_object_or_404(Discussion, pk=self.kwargs['pk'])
        return (
            discussion.messages.visible()
            .chronological()
            .select_related('author')
        )


class DiscussionMessageCreateView(APIView):
    """
    POST /api/communities/discussions/<id>/messages/
    Post a message. Rules:
      - Discussion must exist.
      - Discussion must be active (open + timer not expired).
      - User must be a member of the community.
      - Respects `is_anonymous` from the payload.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, pk):
        discussion = get_object_or_404(Discussion.objects.select_related('community'), pk=pk)

        if not discussion.is_active:
            return Response(
                {'detail': 'This discussion has closed.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not is_member(request.user, discussion.community):
            return Response(
                {'detail': 'Join this community to participate in discussions.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = DiscussionMessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            message = DiscussionMessage.objects.create(
                discussion=discussion,
                author=request.user,
                content=serializer.validated_data['content'],
                is_anonymous=serializer.validated_data.get('is_anonymous', True),
            )

            # Notify previous participants who have posted in this
            # discussion at least once, excluding the message author.
            #
            # "Eligible previous participants" = users who have posted
            # in this discussion (excluding the current author). We
            # don't notify every community member — only those who
            # have shown interest in this specific thread.
            from apps.notifications.services.create import notify_discussion_message
            from django.contrib.auth import get_user_model
            User = get_user_model()

            participant_ids = (
                DiscussionMessage.objects.filter(discussion=discussion)
                .exclude(author=request.user)
                .values_list('author_id', flat=True)
                .distinct()
            )
            for participant in User.objects.filter(id__in=participant_ids):
                notify_discussion_message(
                    discussion=discussion,
                    message=message,
                    participant=participant,
                )

        return Response(
            DiscussionMessageSerializer(message, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class DiscussionMessageDeleteView(APIView):
    """
    POST /api/communities/discussions/messages/<message_id>/delete/

    Moderator-only removal of an inappropriate discussion message.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, message_id):
        message = get_object_or_404(DiscussionMessage, pk=message_id)
        if not is_admin_or_moderator(request.user, message.discussion.community):
            return Response({'detail': 'Forbidden.'}, status=403)

        reason = request.data.get('reason', '')[:255]
        message.is_removed = True
        message.removed_by = request.user
        message.removed_reason = reason
        message.save(update_fields=['is_removed', 'removed_by', 'removed_reason'])
        return Response(status=204)


class CommunityWarnMemberView(APIView):
    """
    POST /api/communities/<slug>/members/<user_id>/warn/

    Issue a warning. Applies the 3-in-7-days auto-suspension rule.
    Moderator and admin only.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug, user_id):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin_or_moderator(request.user, community):
            return Response({'detail': 'Forbidden.'}, status=403)

        target = get_object_or_404(User, pk=user_id)
        if target.id == request.user.id:
            return Response({'detail': "You can't warn yourself."}, status=400)

        membership = get_membership(target, community)
        if not membership:
            return Response({'detail': 'User is not a member.'}, status=404)

        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'Reason is required.'}, status=400)

        issue_warning(membership=membership, issued_by=request.user, reason=reason)

        return Response({
            'detail': 'Warning issued.',
            'warning_count': membership.warnings.count(),
            'is_suspended': membership.is_suspended,
        })


# Admin actions
class CommunitySuspendMemberView(APIView):
    """POST /api/communities/<slug>/members/<user_id>/suspend/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug, user_id):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin(request.user, community):
            return Response({'detail': 'Only admins can suspend members.'}, status=403)

        target = get_object_or_404(User, pk=user_id)
        membership = get_membership(target, community)
        if not membership:
            return Response({'detail': 'User is not a member.'}, status=404)

        days = int(request.data.get('days', 30))
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'Reason is required.'}, status=400)

        suspend_member(
            membership=membership, suspended_by=request.user,
            reason=reason, days=days,
        )
        return Response({'detail': 'Member suspended.', 'until': membership.suspended_until})

class CommunityUnsuspendMemberView(APIView):
    """POST /api/communities/<slug>/members/<user_id>/unsuspend/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug, user_id):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin(request.user, community):
            return Response({'detail': 'Forbidden.'}, status=403)
        target = get_object_or_404(User, pk=user_id)
        membership = get_membership(target, community)
        if not membership:
            return Response({'detail': 'User is not a member.'}, status=404)
        unsuspend_member(membership=membership)
        return Response({'detail': 'Suspension lifted.'})


class CommunityRemoveMemberView(APIView):
    """POST /api/communities/<slug>/members/<user_id>/remove/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug, user_id):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin(request.user, community):
            return Response({'detail': 'Only admins can remove members.'}, status=403)
        target = get_object_or_404(User, pk=user_id)
        membership = get_membership(target, community)
        if not membership:
            return Response({'detail': 'User is not a member.'}, status=404)
        remove_member(membership=membership, removed_by=request.user)
        return Response(status=204)


class CommunityAssignModeratorView(APIView):
    """POST /api/communities/<slug>/moderators/assign/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'detail': 'user_id is required.'}, status=400)
        target = get_object_or_404(User, pk=user_id)
        try:
            membership = assign_moderator(
                community=community, user=target, assigned_by=request.user,
            )
        except PermissionError as e:
            return Response({'detail': str(e)}, status=403)
        except ValueError as e:
            return Response({'detail': str(e)}, status=400)
        return Response(MembershipSerializer(membership).data)


class CommunityRemoveModeratorView(APIView):
    """POST /api/communities/<slug>/moderators/remove/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'detail': 'user_id is required.'}, status=400)
        target = get_object_or_404(User, pk=user_id)
        try:
            remove_moderator(community=community, user=target, removed_by=request.user)
        except PermissionError as e:
            return Response({'detail': str(e)}, status=403)
        return Response(status=204)


class CommunityAssignAdminView(APIView):
    """POST /api/communities/<slug>/admins/assign/ — admin only."""
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'detail': 'user_id is required.'}, status=400)
        target = get_object_or_404(User, pk=user_id)
        try:
            membership = assign_admin(
                community=community, user=target, assigned_by=request.user,
            )
        except PermissionError as e:
            return Response({'detail': str(e)}, status=403)
        except ValueError as e:
            return Response({'detail': str(e)}, status=400)
        return Response(MembershipSerializer(membership).data)


# Manage dashboard
class CommunityManageRosterView(generics.ListAPIView):
    """
    GET /api/communities/<slug>/manage/members/

    Full member roster with roles, suspension state, and warning
    counts. Admin-only.
    """
    serializer_class = MembershipSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        community = get_object_or_404(Community, slug=self.kwargs['slug'])
        if not is_admin(self.request.user, community):
            return CommunityMembership.objects.none()
        return (
            CommunityMembership.objects
            .filter(community=community)
            .select_related('user')
            .order_by('-joined_at')
        )


class CommunityManageWarningsView(generics.ListAPIView):
    """
    GET /api/communities/<slug>/manage/members/<user_id>/warnings/
    """
    serializer_class = WarningSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        community = get_object_or_404(Community, slug=self.kwargs['slug'])
        if not is_admin_or_moderator(self.request.user, community):
            return CommunityWarning.objects.none()
        return (
            CommunityWarning.objects
            .filter(membership__community=community, membership__user_id=self.kwargs['user_id'])
            .select_related('issued_by')
            .order_by('-created_at')
        )


class CommunityManageAnalyticsView(APIView):
    """
    GET /api/communities/<slug>/manage/analytics/

    High-level counts for the manage dashboard. Admin-only.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get(self, request, slug):
        community = get_object_or_404(Community, slug=slug)
        if not is_admin(request.user, community):
            return Response({'detail': 'Forbidden.'}, status=403)

        member_count = community.memberships.count()
        moderator_count = community.moderators.count()
        admin_count = community.admins.count()
        pending_posts = community.posts.filter(status='pending').count()
        approved_posts = community.posts.filter(status='approved').count()
        rejected_posts = community.posts.filter(status='rejected').count()
        suspended_members = community.memberships.filter(is_suspended=True).count()

        return Response({
            'member_count': member_count,
            'moderator_count': moderator_count,
            'admin_count': admin_count,
            'pending_posts': pending_posts,
            'approved_posts': approved_posts,
            'rejected_posts': rejected_posts,
            'suspended_members': suspended_members,
        })


class CommunityPostCommentDetailView(generics.DestroyAPIView):
    """
    DELETE /api/communities/posts/comments/<comment_id>/

    Soft-delete a community post comment.
    """
    permission_classes = [permissions.IsAuthenticated]
    queryset = CommunityPostComment.objects.filter(is_removed=False)

    def perform_destroy(self, instance):
        user = self.request.user
        community = instance.post.community

        allowed = (
            user.id == instance.author_id
            or is_admin_or_moderator(user, community)
        )
        if not allowed:
            raise permissions.PermissionDenied()

        instance.is_removed = True
        instance.removed_by = user
        instance.save(update_fields=['is_removed', 'removed_by'])

        # Soft-delete replies
        CommunityPostComment.objects.filter(parent=instance).update(is_removed=True)