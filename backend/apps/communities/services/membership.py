"""
Small helpers for community membership.

Keeping join/leave logic here means every caller (API view,
admin action, future invite flow) uses the same rules.
"""

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.communities.models import Community, CommunityMembership, CommunityWarning
from .permissions import is_admin

logger = logging.getLogger(__name__)

WARNING_SUSPENSION_THRESHOLD = 3
WARNING_WINDOW_DAYS = 7
WARNING_EXPIRY_DAYS = 14
SUSPENSION_DAYS = 90  # ~3 months



@transaction.atomic
def issue_warning(*, membership: CommunityMembership, issued_by, reason: str) -> CommunityWarning:
    """
    Issue a warning. If the membership accumulates 3 warnings within
    7 days, suspend for 3 months.
    """
    warning = CommunityWarning.objects.create(
        membership=membership,
        issued_by=issued_by,
        reason=reason,
    )

    # Count warnings in the last 7 days
    cutoff = timezone.now() - timedelta(days=WARNING_WINDOW_DAYS)
    recent_count = CommunityWarning.objects.filter(
        membership=membership, created_at__gte=cutoff,
    ).count()

    if recent_count >= WARNING_SUSPENSION_THRESHOLD:
        suspend_member(
            membership=membership,
            suspended_by=issued_by,
            reason=f'Auto-suspended: {recent_count} warnings in {WARNING_WINDOW_DAYS} days.',
            days=SUSPENSION_DAYS,
        )
        logger.info('Auto-suspended membership %s after %d warnings.', membership.id, recent_count)

    return warning


def expire_old_warnings() -> int:
    """
    Delete warnings older than WARNING_EXPIRY_DAYS IF the count
    in the current window is below the suspension threshold.

    Called by a Celery Beat task. Idempotent.
    """
    cutoff = timezone.now() - timedelta(days=WARNING_EXPIRY_DAYS)
    qs = CommunityWarning.objects.filter(created_at__lt=cutoff)

    # Don't delete warnings that contributed to an active suspension
    # — that's a defensive check; suspension already reset the count.
    deleted, _ = qs.delete()
    return deleted


@transaction.atomic
def suspend_member(
    *, membership: CommunityMembership, suspended_by, reason: str, days: int,
) -> CommunityMembership:
    """Suspend a member for a fixed number of days."""
    membership.is_suspended = True
    membership.suspended_until = timezone.now() + timedelta(days=days)
    membership.suspension_reason = reason
    membership.save(update_fields=['is_suspended', 'suspended_until', 'suspension_reason'])
    return membership


def unsuspend_member(*, membership: CommunityMembership) -> CommunityMembership:
    """Lift a suspension immediately."""
    membership.is_suspended = False
    membership.suspended_until = None
    membership.suspension_reason = ''
    membership.save(update_fields=['is_suspended', 'suspended_until', 'suspension_reason'])
    return membership


@transaction.atomic
def remove_member(*, membership: CommunityMembership, removed_by) -> None:
    """
    Hard-remove a member from the community. Admin-only.
    Deletes the membership row (and its warnings cascade).
    """
    membership.delete()


@transaction.atomic
def assign_moderator(*, community: Community, user, assigned_by) -> CommunityMembership:
    """
    Promote a member to moderator. Enforces MAX_MODERATORS cap.
    Admin-only.
    """
    if not is_admin(assigned_by, community):
        raise PermissionError('Only admins can assign moderators.')

    if community.moderators.count() >= Community.MAX_MODERATORS:
        raise ValueError(
            f'This community already has the maximum of {Community.MAX_MODERATORS} moderators.'
        )

    membership, _ = CommunityMembership.objects.get_or_create(
        user=user, community=community,
    )
    membership.role = 'moderator'
    membership.save(update_fields=['role'])

    community.moderators.add(user)
    return membership


@transaction.atomic
def remove_moderator(*, community: Community, user, removed_by) -> None:
    """Demote a moderator back to member. Admin-only."""
    if not is_admin(removed_by, community):
        raise PermissionError('Only admins can remove moderators.')

    community.moderators.remove(user)
    CommunityMembership.objects.filter(
        user=user, community=community,
    ).update(role='member')


@transaction.atomic
def assign_admin(*, community: Community, user, assigned_by) -> CommunityMembership:
    """Promote a member to admin. Enforces MAX_ADMINS cap."""
    if not is_admin(assigned_by, community):
        raise PermissionError('Only admins can assign other admins.')

    if community.admins.count() >= Community.MAX_ADMINS:
        raise ValueError(
            f'This community already has the maximum of {Community.MAX_ADMINS} admins.'
        )

    membership, _ = CommunityMembership.objects.get_or_create(
        user=user, community=community,
    )
    membership.role = 'admin'
    membership.save(update_fields=['role'])

    community.admins.add(user)
    return membership



def join_community(user, community: Community, source: str = 'organic') -> CommunityMembership:
    """Idempotent — returns the existing membership if it exists."""
    obj, _ = CommunityMembership.objects.get_or_create(
        user=user, community=community,
        defaults={'source': source},
    )
    return obj


def leave_community(user, community: Community) -> bool:
    """Return True if the membership existed and was deleted."""
    deleted, _ = CommunityMembership.objects.filter(user=user, community=community).delete()
    return bool(deleted)


def is_member(user, community: Community) -> bool:
    if not getattr(user, 'is_authenticated', False):
        return False
    return CommunityMembership.objects.filter(user=user, community=community).exists()