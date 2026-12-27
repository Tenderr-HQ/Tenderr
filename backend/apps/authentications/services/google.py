import logging

from django.conf import settings
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework.exceptions import ValidationError

logger = logging.getLogger(__name__)

def _allowed_google_client_ids() -> list[str]:
    """
    Return all Google client IDs the server accepts tokens for.

    Configured via env vars:
      - GOOGLE_CLIENT_ID         (web)
      - GOOGLE_CLIENT_ID_IOS     (iOS)
      - GOOGLE_CLIENT_ID_ANDROID (Android)

    Multiple values can be comma-separated in each env var for
    development/staging/prod client IDs.
    """
    ids = []
    for env_var in ('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_ID_IOS', 'GOOGLE_CLIENT_ID_ANDROID'):
        raw = getattr(settings, env_var, '') or ''
        for cid in str(raw).split(','):
            cid = cid.strip()
            if cid:
                ids.append(cid)
    return ids

def verify_google_token(id_token_str: str) -> dict:
    """
    Verify a Google id_token.

    Tries each allowed client ID as the audience until one matches.
    Raises ValidationError if none match (invalid token, wrong
    audience, expired, or attacker's token).
    """
    allowed = _allowed_google_client_ids()
    if not allowed:
        logger.error('No Google client IDs configured')
        raise ValidationError({'id_token': 'Google authentication is not configured.'})

    last_error = None
    for audience in allowed:
        try:
            info = google_id_token.verify_oauth2_token(
                id_token_str,
                google_requests.Request(),
                audience,
            )
            if not info.get('email_verified'):
                raise ValidationError({'id_token': 'Google email is not verified.'})
            return {
                'email': info['email'].lower(),
                'uid': info['sub'],
                'name': info.get('name', ''),
                'picture': info.get('picture', ''),
                'raw': info,
            }
        except ValueError as exc:
            last_error = exc
            continue

    # No audience matched — token is invalid, expired, or from an
    # attacker's app
    raise ValidationError({
        'id_token': f'Invalid Google token: {last_error}',
    })

    
# def verify_google_token(id_token_str: str, audience: str | None = None) -> dict:
#     expected_audience = audience or settings.GOOGLE_CLIENT_ID
#     try:
#         info = google_id_token.verify_oauth2_token(
#             id_token_str,
#             google_requests.Request(),
#             expected_audience,
#         )
#     except ValueError as exc:
#         raise ValidationError({'id_token': f'Invalid Google token: {exc}'})

#     if not info.get('email_verified'):
#         raise ValidationError({'id_token': 'Google email is not verified.'})

#     return {
#         'email': info['email'].lower(),
#         'uid': info['sub'],
#         'name': info.get('name', ''),
#         'picture': info.get('picture', ''),
#         'raw': info,
#     }