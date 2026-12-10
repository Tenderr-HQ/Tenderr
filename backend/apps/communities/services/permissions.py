"""
Pure functions for role checks. Views import from here so the
role rules live in exactly one place.
"""
from apps.communities.models import Community, CommunityMembership


def is_admin(user, community: Community) -> bool:
    if not getattr(user, 'is_authenticated', False):
        return False
    return community.admins.filter(id=user.id).exists()


def is_moderator(user, community: Community) -> bool:
    if not getattr(user, 'is_authenticated', False):
        return False
    return community.moderators.filter(id=user.id).exists()


def is_admin_or_moderator(user, community: Community) -> bool:
    return is_admin(user, community) or is_moderator(user, community)


def get_membership(user, community: Community) -> CommunityMembership | None:
    if not getattr(user, 'is_authenticated', False):
        return None
    return CommunityMembership.objects.filter(user=user, community=community).first()


def can_post(user, community: Community) -> bool:
    """
    A member can post if:
      - they are not suspended
      - they are a member OR admin OR moderator
    """
    if is_admin_or_moderator(user, community):
        return True
    m = get_membership(user, community)
    return m is not None and m.is_active_member()