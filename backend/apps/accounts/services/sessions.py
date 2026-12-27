"""
Session lifecycle helpers.

Called by login/register/oauth views to:
  1. Issue JWT tokens
  2. Record a UserSession with the refresh token's JTI
     (so it can be revoked individually)
"""
import logging

from apps.accounts.models import UserSession
from apps.accounts.utils import get_client_ip, get_user_agent
from apps.authentications.services.tokens import issue_tokens

logger = logging.getLogger(__name__)


def issue_and_record_session(user, request=None) -> dict:
    """
    Issue JWT tokens and record a UserSession row.

    Records the refresh token's `jti` so the session can later
    be revoked via `DELETE /api/accounts/me/sessions/<id>/`.

    Returns the same payload as `issue_tokens()`:
      { 'user': ..., 'access': ..., 'refresh': ... }
    """
    tokens = issue_tokens(user, request=request)

    try:
        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken(tokens['refresh'])
        jti = refresh.payload.get('jti', '')
    except Exception:
        logger.exception('Failed to extract JTI from refresh token')
        jti = ''

    UserSession.objects.create(
        user=user,
        ip=get_client_ip(request) if request else None,
        user_agent=get_user_agent(request) if request else '',
        refresh_jti=jti,
    )

    return tokens