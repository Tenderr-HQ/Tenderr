"""
Explore page endpoints.

Three endpoints, one file:
  - TopSearchedTopicsView  : top 5 categories, ranked
  - ExploreTopicsView      : all categories with 5 random recent posts each
  - SuggestedCommunitiesView : communities the user hasn't joined
  - SuggestedUsersView     : users the viewer can send companion requests to

Why a separate file:
  views.py is already ~600 lines for feed, comments, reactions,
  letters, and saves. Mixing in Explore views makes it hard to
  navigate. Keeping them together here groups the Explore feature
  cohesively — easier to modify, test, and reason about.
"""
from django.db import models
from django.utils import timezone
from datetime import timedelta

from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Block, Companion, User
from apps.communities.models import Community, CommunityMembership
from apps.communities.serializers import CommunityListSerializer
from .constants import POST_CATEGORIES
from .managers import PostQuerySet
from .models import Post
from .serializers import PostSerializer
from apps.accounts.serializers import PublicUserSerializer
from apps.accounts.services.search import search_users


class UniversalSearchView(APIView):
    """
    GET /api/explore/search/?q=<query>

    Universal search across three content types:
      - users         : fuzzy match on username / display_name
      - posts         : fuzzy match on post content (approved only)
      - communities   : fuzzy match on name / description

    Response shape:
      {
        "query": "abuse",
        "users":       { count, results: [...] },   ← paginated
        "posts":       { count, results: [...] },   ← paginated
        "communities": { count, results: [...] },   ← paginated
      }

    Design choices:
      - 20 results per type per page. Frontend renders three tabs.
      - Posts are filtered to approved + not removed + block-aware.
      - Users honor privacy — private profiles are excluded.
      - Communities return all official ones (member counts included).
      - No fuzzy matching on body text longer than needed — this is a
        quick scan, not a full-text index. If it becomes slow, move
        to Postgres full-text (tsvector) later.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        query = (request.query_params.get('q') or '').strip()

        # Empty/short queries return empty results — no point searching.
        if len(query) < 2:
            return Response({
                'query': query,
                'users':       {'count': 0, 'results': []},
                'posts':       {'count': 0, 'results': []},
                'communities': {'count': 0, 'results': []},
            })

        # Users — delegated to the existing service (respects privacy).
        users_qs = search_users(query)[:20]
        users_data = PublicUserSerializer(
            users_qs, many=True, context={'request': request},
        ).data

        # Posts — approved, block-aware, fuzzy content match.
        posts_qs = (
            Post.objects.approved()
            .visible_to(request.user)
            .filter(content__icontains=query)
            .select_related('author')
            .prefetch_related('reactions', 'saved_by')
            .order_by('-created_at')[:20]
        )
        posts_data = PostSerializer(
            posts_qs, many=True, context={'request': request},
        ).data

        # Communities — fuzzy match name or description.
        communities_qs = (
            Community.objects.official()
            .filter(
                models.Q(name__icontains=query)
                | models.Q(description__icontains=query)
            )
            .with_counts()
            .order_by('name')[:20]
        )
        communities_data = CommunityListSerializer(
            communities_qs, many=True, context={'request': request},
        ).data

        return Response({
            'query': query,
            'users':       {'count': len(users_data),       'results': users_data},
            'posts':       {'count': len(posts_data),       'results': posts_data},
            'communities': {'count': len(communities_data), 'results': communities_data},
        })


class TopSearchedTopicsView(APIView):
    """
    GET /api/posts/explore/top-topics/

    Return the top 5 categories, ranked by how active they are.

    MVP ranking: count of approved posts in the last 30 days per
    category. This is a proxy for "most discussed" and requires
    no additional tables. When real search logging is added, this
    endpoint can be flipped to a search-hit ranking behind a query
    param (`?source=searches`).

    Response shape:
      {
        "topics": [
          { "category": "mental_health", "label": "Mental Health", "post_count": 142 },
          ...
        ]
      }

    Why a custom Response and not a serializer:
      The payload is a tiny aggregate list, not a model. A
      serializer would be ceremony for 5 rows.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        cutoff = timezone.now() - timedelta(days=30)

        # Aggregate approved posts in the last 30 days by category.
        rows = (
            Post.objects.approved()
            .filter(created_at__gte=cutoff, is_removed=False)
            .values('category')
            .annotate(post_count=models.Count('id'))
            .order_by('-post_count')
        )

        # Translate the raw category codes to display labels via
        # the same constants the serializers use.
        label_map = dict(POST_CATEGORIES)

        topics = [
            {
                'category': row['category'],
                'label': label_map.get(row['category'], row['category']),
                'post_count': row['post_count'],
            }
            for row in rows[:5]
        ]

        return Response({'topics': topics})


class ExploreTopicsView(APIView):
    """
    GET /api/posts/explore/topics/

    Return all categories, each with 5 random recent posts.

    "Recent" = created in the last 7 days.
    "Random" = Postgres `ORDER BY random()` — new on every request,
    which the frontend benefits from because a page refresh gets
    a fresh shuffle without any cache-busting tricks.

    Response shape:
      {
        "topics": [
          {
            "category": "love",
            "label": "Love",
            "total_recent": 87,
            "sample_posts": [PostDto, PostDto, ...]  // up to 5
          },
          ...
        ]
      }

    Performance note:
      `ORDER BY random()` is a full table scan. For a table up to
      ~10k approved posts this is <20ms. Beyond that, switch to
      TABLESAMPLE or a precomputed random pool. Left as a comment
      so the future reader knows the migration path.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        cutoff = timezone.now() - timedelta(days=7)
        label_map = dict(POST_CATEGORIES)

        topics = []
        for code, label in POST_CATEGORIES:
            # Total recent posts in this category (for the count badge).
            base_qs = (
                Post.objects.approved()
                .visible_to(request.user)
                .filter(category=code, created_at__gte=cutoff, is_removed=False)
            )
            total_recent = base_qs.count()

            # Random 5 from the same set.
            sample_qs = (
                base_qs
                .select_related('author')
                .prefetch_related('reactions', 'saved_by')
                .order_by('?')[:5]
            )

            topics.append({
                'category': code,
                'label': label_map.get(code, code),
                'total_recent': total_recent,
                'sample_posts': PostSerializer(
                    sample_qs, many=True, context={'request': request},
                ).data,
            })

        return Response({'topics': topics})


class SuggestedCommunitiesView(APIView):
    """
    GET /api/posts/explore/communities/

    Suggest up to 5 communities the viewer hasn't joined yet,
    ordered by member count (popular first).

    For anonymous viewers, there's no membership to exclude, so
    we return the 5 most popular official communities.

    Response shape:
      {
        "communities": [CommunityDto, ...]  // up to 5
      }
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        qs = Community.objects.official().with_counts()

        if request.user.is_authenticated:
            joined_ids = CommunityMembership.objects.filter(
                user=request.user,
            ).values_list('community_id', flat=True)
            qs = qs.exclude(id__in=joined_ids)

        qs = qs.order_by('-member_count')[:5]

        return Response({
            'communities': CommunityListSerializer(
                qs, many=True, context={'request': request},
            ).data,
        })


class SuggestedUsersView(APIView):
    """
    GET /api/posts/explore/users/

    Suggest up to 5 users the viewer can send a Companion request
    to right now.

    Exclusion rules:
      - never show the viewer themselves
      - never show users who blocked the viewer
      - never show users the viewer blocked
      - never show users with an existing Companion row (any status)
      - never show users with accepts_companion_requests=False
      - never show deactivated users

    Ordering:
      - most recently active first (last_active, falling back
        to date_joined)
      - this surfaces users who actually use the platform

    For anonymous viewers, we return 5 active public users
    regardless of companion state. The button won't render
    (frontend hides it), but showing profiles drives signups.

    Response shape:
      {
        "users": [PublicUserDto, ...]  // up to 5
      }
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        qs = (
            User.objects.active()
            .filter(accepts_companion_requests=True)
            .exclude(is_profile_private=True)
        )

        if request.user.is_authenticated:
            viewer = request.user

            # Exclude the viewer.
            qs = qs.exclude(id=viewer.id)

            # Exclude users with an existing Companion row in either direction.
            companion_user_ids = (
                Companion.objects.filter(
                    models.Q(initiator=viewer) | models.Q(recipient=viewer)
                ).values_list('initiator_id', 'recipient_id')
            )
            excluded_ids = set()
            for init_id, rec_id in companion_user_ids:
                excluded_ids.add(init_id)
                excluded_ids.add(rec_id)
            excluded_ids.discard(viewer.id)  # keep the viewer's own row available
            if excluded_ids:
                qs = qs.exclude(id__in=excluded_ids)

            # Exclude block relationships in both directions.
            blocked_ids = Block.objects.filter(
                models.Q(blocker=viewer) | models.Q(blocked=viewer)
            ).values_list('blocker_id', 'blocked_id')
            blocked_set = set()
            for a, b in blocked_ids:
                blocked_set.add(a)
                blocked_set.add(b)
            blocked_set.discard(viewer.id)
            if blocked_set:
                qs = qs.exclude(id__in=blocked_set)

        # Order by recency of activity.
        qs = qs.order_by(
            models.F('last_active').desc(nulls_last=True),
            '-date_joined',
        )[:5]

        return Response({
            'users': PublicUserSerializer(
                qs, many=True, context={'request': request},
            ).data,
        })