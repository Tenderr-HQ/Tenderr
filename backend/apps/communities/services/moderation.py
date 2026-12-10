"""
Moderator actions on posts: approve, reject.
"""
import logging
from django.utils import timezone
from apps.communities.models import CommunityPost

logger = logging.getLogger(__name__)


def approve_post(*, post: CommunityPost, moderator) -> CommunityPost:
    post.status = 'approved'
    post.rejection_reason = ''
    post.moderated_by = moderator
    post.moderated_at = timezone.now()
    post.save(update_fields=['status', 'rejection_reason', 'moderated_by', 'moderated_at'])
    return post


def reject_post(*, post: CommunityPost, moderator, reason: str) -> CommunityPost:
    post.status = 'rejected'
    post.rejection_reason = reason
    post.moderated_by = moderator
    post.moderated_at = timezone.now()
    post.save(update_fields=['status', 'rejection_reason', 'moderated_by', 'moderated_at'])
    return post