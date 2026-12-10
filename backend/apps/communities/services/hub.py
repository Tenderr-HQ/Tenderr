"""
Aggregate service for the /communities landing page.

Powers the three-section hub:
  1. Random approved posts + articles from ALL communities (last 7 days)
  2. Suggested communities the viewer hasn't joined
  3. Trending articles from across the platform (last 30 days)
"""
import random
from datetime import timedelta

from django.db.models import Count
from django.utils import timezone

from apps.communities.models import Community, CommunityMembership, CommunityPost


def get_hub_random_posts(*, viewer, limit: int = 5):
    """Random approved posts + articles from any community, last 7 days."""
    cutoff = timezone.now() - timedelta(days=7)
    qs = (
        CommunityPost.objects
        .filter(status='approved', is_archived=False, created_at__gte=cutoff)
        .select_related('author', 'community')
    )
    if viewer and viewer.is_authenticated:
        joined = CommunityMembership.objects.filter(user=viewer).values_list('community_id', flat=True)
        qs = qs.exclude(community_id__in=joined)
    ids = list(qs.values_list('id', flat=True))
    if not ids:
        return CommunityPost.objects.none()
    sampled = random.sample(ids, min(limit, len(ids)))
    return CommunityPost.objects.filter(id__in=sampled).select_related('author', 'community')


def get_suggested_communities(*, viewer, limit: int = 5):
    """Communities the viewer hasn't joined, ordered by member count."""
    qs = Community.objects.official().with_counts()
    if viewer and viewer.is_authenticated:
        joined = CommunityMembership.objects.filter(user=viewer).values_list('community_id', flat=True)
        qs = qs.exclude(id__in=joined)
    return qs.order_by('-member_count')[:limit]


def get_trending_articles(*, viewer, limit: int = 5):
    """Top articles by engagement (reactions + comments) in the last 30 days."""
    cutoff = timezone.now() - timedelta(days=30)
    return (
        CommunityPost.objects
        .filter(
            status='approved', is_archived=False, kind='article', created_at__gte=cutoff,
        )
        .annotate(engagement=Count('comments'))
        .select_related('author', 'community')
        .order_by('-engagement', '-created_at')[:limit]
    )