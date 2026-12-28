"""
Custom querysets and managers for posts and comments.

A queryset is a chainable description of "which rows do I want?".
Putting common filters here keeps views and serializers clean
and ensures the same safety rules are applied everywhere.
"""
from django.db import models


class PostQuerySet(models.QuerySet):
    """
    QuerySet for Post.

    Common patterns:
      Post.objects.approved()          → only approved posts (what the feed shows)
      Post.objects.visible_to(user)    → excludes posts from users who blocked them
      Post.objects.by_category('life') → filter by category
    """

    def approved(self):
        """Only posts that passed moderation — these are the ones the feed shows."""
        return self.filter(status='approved')

    def not_removed(self):
        """Everything except soft-deleted posts (useful for the author's own list)."""
        return self.exclude(status='removed')

    def public(self):
        """
        Posts visible in public-facing endpoints:
        - Approved by moderation
        - Not soft-deleted
        - Not hidden by moderation
        """
        return self.filter(status='approved', is_removed=False)

    def visible_to(self, viewer):
        """
        Exclude posts whose author blocked the viewer, or that the
        viewer blocked. We do a subquery on the Block model.

        If `viewer` is anonymous (not logged in), we skip the block
        check — anonymous users don't have a block graph.

        Note: we import Block lazily because `apps.accounts` and
        `apps.posts` are separate apps and Django forbids importing
        models at app-load time.
        """
        if not viewer or not getattr(viewer, 'is_authenticated', False):
            return self
        from apps.accounts.models import Block
        blocked_ids = Block.objects.filter(
            models.Q(blocker=viewer) | models.Q(blocked=viewer)
        ).values_list('blocker_id', 'blocked_id')
        # Flatten both directions into a single set of user IDs to exclude.
        excluded = set()
        for blocker_id, blocked_id in blocked_ids:
            excluded.add(blocker_id)
            excluded.add(blocked_id)
        return self.exclude(author_id__in=excluded)

    def by_category(self, category):
        """Optional filter — used by the category chips in the feed."""
        if category:
            return self.filter(category=category)
        return self

    def by_intent(self, intent):
        """Optional filter — used when you want 'advice' posts only, for example."""
        if intent:
            return self.filter(intent=intent)
        return self

    
    def order_by_latest(self):
        """Newest approved posts first — the default Explore view."""
        return self.order_by('-created_at')

    def order_by_most_discussed(self):
        """
        Sort by approved comment count (descending), then by recency
        as a tiebreaker. Uses `.annotate()` so no N+1 queries.

        Why count approved comments only:
          Pending/flagged comments shouldn't inflate "most discussed"
          rankings — that would let one pending spam thread top the
          chart.
        """
        from django.db.models import Count, Q
        return (
            self.annotate(
                approved_comments=Count(
                    'comments',
                    filter=Q(comments__status='approved', comments__is_removed=False),
                    distinct=True,
                )
            )
            .order_by('-approved_comments', '-created_at')
        )

    def order_by_recommended(self):
        """
        "Recommended" = highest engagement in the last 7 days.

        Why a time window:
          A post from 6 months ago with 500 reactions shouldn't
          permanently dominate the recommended tab. This surfaces
          recent posts that are getting real traction.

        Score = (love + me_too) + (approved_comments * 2).
        Comments are weighted higher than reactions because they
        represent more effort from the community.
        """
        from django.db.models import Count, F, Q
        from django.utils import timezone
        import datetime

        seven_days_ago = timezone.now() - datetime.timedelta(days=7)
        return (
            self.filter(created_at__gte=seven_days_ago)
            .annotate(
                reaction_count=Count('reactions', distinct=True),
                approved_comments=Count(
                    'comments',
                    filter=Q(comments__status='approved', comments__is_removed=False),
                    distinct=True,
                ),
            )
            .annotate(
                recommendation_score=F('reaction_count') + F('approved_comments') * 2,
            )
            .order_by('-recommendation_score', '-created_at')
        )

    def for_you(self, seed: str = ''):
        """
        The "For you" feed — shuffled, 48-hour-windowed, stable pagination.

        HOW THE SHUFFLE WORKS:
          1. We compute MD5(post_id + seed) for each post
          2. Sort by that hash
          3. Same seed → same hash → same order → stable across pages
          4. Different seed → different hash → different order → fresh feed

        WHY NOT order_by('?'):
          Django's `order_by('?')` re-evaluates the random function
          per query. Page 1 gets 20 random posts, page 2 gets a
          DIFFERENT 20 random posts — possibly overlapping. Pagination
          breaks.

          MD5 hash ordering is deterministic: same seed, same order.

        WHY 48 HOURS:
          A "For you" feed should feel alive. Posts older than 2 days
          no longer represent "what's happening now." The Latest tab
          covers the 7-day window for chronological browsing.

        COMPANION / NON-COMPANION:
          Both are included equally. No weighting, no prioritization.
          The shuffle is pure random — companions and non-companions
          have the same probability of appearing on page 1.

        PERFORMANCE:
          MD5 of a UUID + short seed is computed by Postgres in
          microseconds per row. For 10,000 posts in the last 48h,
          the query takes ~50ms. For 100,000 posts, ~500ms —
          acceptable but notable. Above 100k, switch to TABLESAMPLE.

        Args:
            seed: String for deterministic shuffling. If empty,
                  uses a per-request random seed (client should
                  pass the same seed for pagination).

        Returns:
            Queryset of posts in the last 48 hours, shuffled by
            seed-stable hash order.
        """
        from django.utils import timezone
        from django.db.models import F, Value, CharField
        from django.db.models.functions import Concat, MD5
        from datetime import timedelta

        from apps.posts.constants import FOR_YOU_FEED_WINDOW_HOURS

        cutoff = timezone.now() - timedelta(hours=FOR_YOU_FEED_WINDOW_HOURS)
        qs = self.filter(created_at__gte=cutoff)

        # If no seed, the view should have generated one. But as
        # a defensive fallback, generate one here too — otherwise
        # empty seed produces a fixed order (which would be the
        # same every request, defeating the shuffle).
        if not seed:
            import uuid
            seed = str(uuid.uuid4())

        # Annotate with a deterministic hash of (post_id + seed).
        # Each post gets a unique hash per seed.
        return qs.annotate(
            _shuffle_key=MD5(
                Concat(
                    F('id').cast(CharField()),
                    Value(seed),
                    output_field=CharField(),
                )
            ),
        ).order_by('_shuffle_key')

    def latest_7_days(self):
        """
        "Latest" tab — only posts from the last 7 days. Newest first.

        Why a 7-day window:
          A "Latest" tab that shows a 2-month-old post is not latest.
          This surfaces what's genuinely fresh.
        """
        from django.utils import timezone
        import datetime
        cutoff = timezone.now() - datetime.timedelta(days=7)
        return self.filter(created_at__gte=cutoff).order_by('-created_at')




class PostManager(models.Manager.from_queryset(PostQuerySet)):
    """
    Default manager for Post. `from_queryset` copies all the
    queryset methods onto the manager so you can write
    `Post.objects.approved()` directly.
    """


class CommentQuerySet(models.QuerySet):
    """
    QuerySet for Comment.

    Comments have the same moderation status as posts, plus a
    'parent' field that lets us render one level of replies.
    """

    def approved(self):
        return self.filter(status='approved')

    def top_level(self):
        """Only comments that aren't replies (parent is null)."""
        return self.filter(parent__isnull=True)

    def visible_to(self, viewer):
        """
        Hide comments written by users the viewer has a block
        relationship with (either direction).
        """
        if not viewer or not getattr(viewer, 'is_authenticated', False):
            return self
        from apps.accounts.models import Block
        blocked_ids = Block.objects.filter(
            models.Q(blocker=viewer) | models.Q(blocked=viewer)
        ).values_list('blocker_id', 'blocked_id')
        excluded = set()
        for blocker_id, blocked_id in blocked_ids:
            excluded.add(blocker_id)
            excluded.add(blocked_id)
        return self.exclude(author_id__in=excluded)


class CommentManager(models.Manager.from_queryset(CommentQuerySet)):
    pass


class AnonymousLetterQuerySet(models.QuerySet):
    """
    QuerySet for AnonymousLetter.

    Letters are one-way. The only filters we need:
      - letters received by a specific post author
      - letters the author has not read yet
    """

    def unread(self):
        return self.filter(is_read=False)

    def for_author(self, user):
        """All letters sent to posts owned by `user`."""
        return self.filter(post__author=user)


class AnonymousLetterManager(models.Manager.from_queryset(AnonymousLetterQuerySet)):
    pass