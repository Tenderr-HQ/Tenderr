import logging
from rest_framework.permissions import BasePermission

logger = logging.getLogger(__name__)



class IsProviderAvailable(BasePermission):
    """Abstraction for future feature flags (e.g. Apple sign-in toggle)."""

    def has_permission(self, request, view):
        return True

"""
Authentication-related permission classes.

IsEmailVerified is the single source of truth for "can this
authenticated user access protected endpoints?" — no other class
or view should re-implement this check.
"""


class IsEmailVerified(BasePermission):
    """
    Deny requests from authenticated users whose email hasn't been
    verified yet.

    DESIGN NOTES:

    1. Always reads from the DB, never trusts the JWT.
       The frontend checks the JWT payload for fast UI gating, but
       the JWT can be stale — a user who verified on another device
       still carries the old token until it refreshes. This class
       queries `user.email_verified_at` from the database on every
       request, so verification on one device takes effect on
       every device without requiring a re-login.

    2. Works with the existing user object.
       `request.user` is already the resolved User instance from
       JWTAuthentication. Reading `.email_verified_at` from it costs
       no extra query in the common case (the user was just fetched
       to authenticate the token) unless the view later accesses a
       cached attribute.

    3. Fails closed.
       Any unexpected state — missing `email_verified_at` attribute,
       None user — returns False. Never accidentally allows a request.

    4. Non-authenticated users are handled by IsAuthenticated.
       This class does NOT check `is_authenticated`. That's the
       responsibility of the `DEFAULT_PERMISSION_CLASSES` or of a
       separate `IsAuthenticated` on the view. In practice, every
       endpoint that requires IsEmailVerified also has
       IsAuthenticated (directly or via defaults).
    """

    message = (
        'Please verify your email address before continuing. '
        'Check your inbox for the verification link.'
    )

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not getattr(user, 'is_authenticated', False):
            # Unauthenticated — IsAuthenticated will handle the 401.
            # Returning False here would short-circuit to a 403 with
            # the wrong message.
            return False

        # Optional escape hatch: staff can bypass email verification
        # for support work. Remove this if you want staff to verify
        # like everyone else.
        if getattr(user, 'is_staff', False):
            return True

        # Always re-check against the DB — never trust cached user
        # attributes that might be stale. In practice, request.user
        # is freshly fetched by JWTAuthentication, so this is cheap.
        # We use `User.objects.filter(...).exists()` rather than
        # `user.email_verified_at` to guarantee a DB read even if
        # something cached the attribute on the User instance.
        from django.contrib.auth import get_user_model
        User = get_user_model()
        return User.objects.filter(
            pk=user.pk,
            email_verified_at__isnull=False,
        ).exists()