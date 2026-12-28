"""
Views (endpoints) for the posts app.

Each View class corresponds to one or more HTTP methods against
one URL pattern. The URLs themselves are wired in urls.py.
"""
from django.db import models
import logging

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.conf import settings


from apps.posts.constants import (
    COMMENTS_PAGE_SIZE,
    FEED_PAGE_SIZE,
    LETTERS_PAGE_SIZE,
)
from apps.posts.models import AnonymousLetter, Comment, Post, Reaction, SavedPost
from apps.posts.serializers import SavedPostSerializer

from apps.posts.permissions import (
    CanInteractWithPost,
    CommentsEnabled,
    IsAuthorOrReadOnly,
)
from apps.posts.serializers import (
    AnonymousLetterCreateSerializer,
    AnonymousLetterInboxSerializer,
    CommentCreateSerializer,
    CommentSerializer,
    PostCreateSerializer,
    PostSerializer,
)
from apps.authentications.permissions import IsEmailVerified
from apps.posts.services.feed import build_feed
from apps.posts.managers import PostQuerySet

logger = logging.getLogger(__name__)


# Feed
class FeedListView(generics.ListAPIView):
    serializer_class = PostSerializer
    permission_classes = [permissions.AllowAny]

    def _resolve_seed(self) -> str:
        """
        Determine the seed for this request.

        If the client passed `seed` in the query string, use it.
        Otherwise generate a new one and cache it on the request
        so both `get_queryset()` and `list()` see the same value.
        """
        if hasattr(self, '_cached_seed'):
            return self._cached_seed

        seed = self.request.query_params.get('seed', '').strip()
        if not seed:
            import uuid
            seed = str(uuid.uuid4())

        self._cached_seed = seed
        return seed

    def get_queryset(self):
        viewer = self.request.user
        qs = Post.objects.public().visible_to(viewer)

        category = self.request.query_params.get('category')
        intent = self.request.query_params.get('intent')
        qs = qs.by_category(category).by_intent(intent)

        tab = self.request.query_params.get('tab', 'for_you')

        if tab == 'most_discussed':
            return qs.order_by_most_discussed()
        if tab == 'latest':
            return qs.latest_7_days()
        if tab == 'recommended':
            return qs.order_by_recommended()

        # for_you — use the seed
        seed = self._resolve_seed()
        qs = qs.for_you(seed=seed)

        return (
            qs.select_related('author')
            .prefetch_related('reactions', 'saved_by')
        )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)

        # Return the seed header on the first for_you request
        # (client didn't send one, we generated it)
        tab = request.query_params.get('tab', 'for_you')
        client_seed = request.query_params.get('seed', '').strip()

        if tab == 'for_you' and not client_seed:
            response['X-Feed-Seed'] = self._resolve_seed()

        return response


class MyPostsView(generics.ListAPIView):
    """
    GET /api/posts/mine/
    Returns all posts by the current user (approved, pending, and
    even removed — because the author should be able to see their
    own moderation state).
    """
    serializer_class = PostSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        return (
            Post.objects.filter(author=self.request.user)
            .select_related('author')
            .prefetch_related('reactions')
            .order_by('-created_at')
        )


class PostCreateView(generics.CreateAPIView):
    """
    POST /api/posts/
    Create a new post. Author is set from request.user.
    """
    serializer_class = PostCreateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def create(self, request, *args, **kwargs):
        # Use the write serializer for validation, but the read
        # serializer for the response — so the client immediately
        # gets author_info, reactions, etc.
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        post = write.save(
            author=request.user, 
            status='approved' if settings.MODERATION_AUTO_APPROVE else 'pending',
        )
        return Response(
            PostSerializer(post, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

class PostDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = PostSerializer
    permission_classes = [permissions.AllowAny, IsAuthorOrReadOnly]

    def get_queryset(self):
        base = Post.objects.filter(is_removed=False)
        if self.request.user.is_authenticated:
            # Approved posts + user's own posts (any status)
            qs = base.filter(
                models.Q(status='approved') | models.Q(author=self.request.user)
            )
            # Exclude posts from users in a block relationship
            qs = qs.visible_to(self.request.user)
            return qs
        return base.filter(status='approved')


    def perform_destroy(self, instance):
        instance.is_removed = True
        instance.save()

# class PostDetailView(generics.RetrieveDestroyAPIView):
#     """
#     GET    /api/posts/<id>/   → single post (respects privacy & blocks)
#     DELETE /api/posts/<id>/   → soft-delete (author only)
#     """
#     serializer_class = PostSerializer
#     permission_classes = [permissions.IsAuthenticated, IsEmailVerified, IsAuthorOrReadOnly]

#     def get_queryset(self):
#         # Author can see their own pending/removed posts; everyone
#         # else only sees approved posts.
#         if self.request.user.is_authenticated:
#             return Post.objects.filter(
#                 models.Q(status='approved', is_removed=False)
#                 | models.Q(author=self.request.user)
#             )
#         return Post.objects.filter(status='approved', is_removed=False)

#     def perform_destroy(self, instance):
#         # Soft delete only — never hard-delete from the API.
#         instance.is_removed = True
#         instance.save(update_fields=['is_removed'])


# Comments  
class CommentListView(generics.ListAPIView):
    """
    GET /api/posts/<post_id>/comments/
    Returns approved top-level comments for a post, with their reply
    counts. Use the child endpoint to fetch replies.
    """
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        post = get_object_or_404(Post, pk=self.kwargs['post_id'], status='approved', is_removed=False)
        if not post.allow_comments:
            return Comment.objects.none()
        return (
            post.comments.approved()
            .top_level()
            .filter(is_removed=False)
            .visible_to(self.request.user)
            .select_related('author', 'post')
            .order_by('created_at')
        )

class CommentCreateView(generics.CreateAPIView):
    """
    POST /api/posts/<post_id>/comments/
    Create a top-level comment or a one-level reply.

    Business rules enforced here:
      - post must exist and be approved
      - post must allow comments
      - parent (if provided) must be a top-level comment on the same post
      - viewer must not be blocked by the post author
    """
    serializer_class = CommentCreateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def create(self, request, post_id):
        post = get_object_or_404(Post, pk=post_id, status='approved', is_removed=False)

        if not post.allow_comments:
            return Response(
                {'detail': 'Comments are disabled for this post.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not post.can_be_viewed_by(request.user):
            return Response(
                {'detail': 'You cannot comment on this post.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        parent_id = write.validated_data.get('parent')

        parent = None
        if parent_id:
            parent = Comment.objects.filter(
                pk=parent_id, post=post, status='approved', is_removed=False,
            ).first()
            if not parent:
                return Response({'detail': 'Parent comment not found.'}, status=400)
            if parent.parent_id is not None:
                return Response(
                    {'detail': 'Replies are one level deep only.'},
                    status=400,
                )

        with transaction.atomic():
            comment = write.save(
                author=request.user, 
                post=post, parent=parent, 
                status='approved' if settings.MODERATION_AUTO_APPROVE else 'pending',
            )

            # Fire the appropriate notification based on whether this
            # is a top-level comment or a reply.
            #
            # MODERATION NOTE: The comment is created with status
            # 'pending' (from the model default) or 'approved' (if
            # MODERATION_AUTO_APPROVE is on). We notify regardless —
            # the recipient sees the notification, and the comment
            # itself is only visible in the UI once approved. This
            # matches the "notify on creation" pattern; the
            # alternative (notify only when approved) requires
            # hooking into the moderation pipeline.
            from apps.notifications.services.create import (
                notify_comment, notify_reply,
            )
            if parent is None:
                notify_comment(post=post, comment=comment)
            else:
                notify_reply(parent_comment=parent, reply=comment)

        return Response(
            CommentSerializer(comment, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class CommentDetailView(generics.DestroyAPIView):
    """
    DELETE /api/posts/comments/<comment_id>/

    Soft-delete a comment (sets is_removed=True).

    Permissions:
      - Author can delete their own comment
      - Post author can delete comments on their post
      - Staff/moderators can delete any comment

    Cascade behavior:
      - If the comment has replies, those replies are also marked
        is_removed=True (a deleted parent hides its children to
        preserve thread coherence)
      - Replies are not hard-deleted — the data is preserved for
        audit
    """
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Comment.objects.filter(is_removed=False)

    def perform_destroy(self, instance):
        user = self.request.user
        post_author_id = instance.post.author_id
        comment_author_id = instance.author_id

        allowed = (
            user.id == comment_author_id    # own comment
            or user.id == post_author_id     # post author deleting comments on their post
            or user.is_staff                 # staff/mod
        )
        if not allowed:
            raise permissions.PermissionDenied(
                'You cannot delete this comment.'
            )

        # Soft delete the comment
        instance.is_removed = True
        instance.save(update_fields=['is_removed'])

        # Soft delete replies to keep the thread coherent
        Comment.objects.filter(parent=instance).update(is_removed=True)


class CommentRepliesView(generics.ListAPIView):
    """
    GET /api/posts/comments/<comment_id>/replies/
    Returns the one-level replies to a top-level comment.
    """
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        parent = get_object_or_404(Comment, pk=self.kwargs['comment_id'], status='approved', is_removed=False)
        return (
            parent.replies.filter(status='approved', is_removed=False)
            .visible_to(self.request.user)
            .select_related('author', 'post')
            .order_by('created_at')
        )


# Reactions
class ReactionToggleView(APIView):
    """
    POST /api/posts/<post_id>/react/
    Body: {"type": "love"} or {"type": "me_too"}
    Toggles the reaction for the current user.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(Post, pk=post_id, status='approved', is_removed=False)
        if not post.can_be_viewed_by(request.user):
            return Response({'detail': 'Unavailable.'}, status=403)

        reaction_type = request.data.get('type')
        if reaction_type not in ('love', 'me_too'):
            return Response({'detail': 'Invalid reaction type.'}, status=400)

        with transaction.atomic():
            existing = Reaction.objects.filter(
                post=post, user=request.user, reaction_type=reaction_type,
            )
            if existing.exists():
                existing.delete()
                toggled = False
            else:
                Reaction.objects.create(post=post, user=request.user, reaction_type=reaction_type)
                toggled = True

                # Notify the post author — but only if it's a new
                # reaction (not a removal) and not self-reaction.
                from apps.notifications.services.create import notify_reaction
                notify_reaction(
                    post=post,
                    reactor=request.user,
                    reaction_type=reaction_type,
                )

        return Response({'toggled': toggled, 'type': reaction_type})



# Anonymous Letters
class LetterSendView(APIView):
    """
    POST /api/posts/<post_id>/letters/
    Send an anonymous letter to the post's author.

    Rules:
      - post must exist, be approved
      - you cannot send a letter to your own post
      - you cannot send more than one letter per post (prevents spam
        via repeated letters; the sender can edit? No — letters are
        immutable. Delete and resend is not allowed either. This is a
        single-touch note.)
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(Post, pk=post_id, status='approved', is_removed=False)
        if post.author_id == request.user.id:
            return Response({'detail': 'You cannot send a letter to yourself.'}, status=400)
        if not post.can_be_viewed_by(request.user):
            return Response({'detail': 'Unavailable.'}, status=403)

        if AnonymousLetter.objects.filter(post=post, sender=request.user).exists():
            return Response(
                {'detail': 'You already sent a letter on this post.'},
                status=409,
            )

        write = AnonymousLetterCreateSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            letter = write.save(post=post, sender=request.user)
            
            from apps.notifications.services.create import notify_letter
            notify_letter(post=post, letter=letter)

        return Response(
            AnonymousLetterInboxSerializer(letter, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class LetterInboxView(generics.ListAPIView):
    """
    GET /api/posts/letters/inbox/
    All letters received on the current user's posts, newest first.
    Only visible to the author of those posts.
    """
    serializer_class = AnonymousLetterInboxSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        return (
            AnonymousLetter.objects.filter(post__author=self.request.user)
            .select_related('sender', 'post')
            .order_by('-created_at')
        )


class LetterMarkReadView(APIView):
    """
    POST /api/posts/letters/<letter_id>/read/
    Mark a letter as read. Only the recipient (post author) can do this.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, letter_id):
        letter = AnonymousLetter.objects.filter(
            pk=letter_id, post__author=request.user,
        ).first()
        if not letter:
            return Response({'detail': 'Not found.'}, status=404)
        if not letter.is_read:
            letter.is_read = True
            letter.save(update_fields=['is_read'])
        return Response({'is_read': True})


class ExploreView(generics.ListAPIView):
    """
    GET /api/posts/explore/

    Explore page — discovery of heart-touching stories.

    Query params:
      ?filter=latest              (default) — newest first
      ?filter=most_discussed               — highest comment count
      ?filter=recommended                  — engagement score, last 7 days

      ?category=love|life|mental_health|family  (optional, any filter)
      ?intent=vent|advice|similar|talk          (optional, any filter)

    The three filters are mutually exclusive (last one wins if multiple
    are passed). All filters respect block relationships and moderation
    status — you only see approved posts from users you're not blocking.
    """
    serializer_class = PostSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        viewer = self.request.user
        qs = Post.objects.approved().visible_to(viewer)

        # Apply category / intent filters first (shared across all sorts)
        category = self.request.query_params.get('category')
        intent = self.request.query_params.get('intent')
        qs = qs.by_category(category).by_intent(intent)

        # Apply the sort
        sort = self.request.query_params.get('filter', 'latest')
        if sort == 'most_discussed':
            qs = qs.order_by_most_discussed()
        elif sort == 'recommended':
            qs = qs.order_by_recommended()
        else:
            qs = qs.order_by_latest()

        return qs.select_related('author').prefetch_related('reactions', 'saved_by')


class SaveToggleView(APIView):
    """
    POST /api/posts/<post_id>/save/

    Toggle the saved state for the current user.
    Response: { saved: boolean }
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request, post_id):
        post = get_object_or_404(Post, pk=post_id, status='approved', is_removed=False)
        if not post.can_be_viewed_by(request.user):
            return Response({'detail': 'Unavailable.'}, status=403)

        obj, created = SavedPost.objects.get_or_create(
            user=request.user, post=post,
        )
        if not created:
            obj.delete()
            return Response({'saved': False})
        return Response({'saved': True}, status=201)


class SavedPostsListView(generics.ListAPIView):
    """
    GET /api/posts/saved/

    All posts saved by the current user, newest save first.
    Includes posts from users the viewer is NOT blocking — but
    the user could have saved a post before blocking the author,
    so we also exclude posts from blocked users.
    """
    serializer_class = PostSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        saved_qs = (
            SavedPost.objects
            .filter(user=self.request.user)
            .select_related('post__author')
            .prefetch_related('post__reactions', 'post__saved_by')
            .order_by('-created_at')
        )
        post_ids = saved_qs.values_list('post_id', flat=True)

        return (
            Post.objects
            .filter(id__in=post_ids, status='approved', is_removed=False)
            .visible_to(self.request.user)
            .select_related('author')
            .prefetch_related('reactions', 'saved_by')
            .order_by('-saved_by__created_at')
        )
