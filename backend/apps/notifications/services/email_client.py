"""
HTTP client for the Next.js email service.

WHY THIS EXISTS:
  All email templates live in the Next.js codebase as React Email
  components. Django does NOT render or send email directly — it
  calls this client, which POSTs to /api/emails/send on the frontend.

  This decouples:
    - Django from template HTML
    - Email sending from business logic (all sends go through one path)
    - Template changes from backend deploys

AUTH:
  Every request carries a Bearer token (EMAIL_SERVICE_SECRET).
  The Next.js route rejects requests without the correct token.
"""
import logging
from typing import Any

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


# Template names accepted by the Next.js email service.
# Keep this in sync with the `templates` map in
# frontend/app/api/emails/send/route.ts.
VALID_TEMPLATE_TYPES = {
    'verify-email',
    'password-reset',
    'welcome',
    'login-alert',
    'digest',
    'moderation-action',
}


def send_email_via_frontend(
    *,
    template_type: str,
    to: str,
    props: dict[str, Any],
    timeout: int = 10,
) -> bool:
    """
    POST to the Next.js email service to render and send an email.

    Args:
        template_type: one of VALID_TEMPLATE_TYPES
        to: recipient email address
        props: template-specific props (user name, link, etc.)
        timeout: seconds to wait for the Next.js service

    Returns:
        True on success, False on any error. Never raises — email
        failure must not break the calling request.
    """
    if template_type not in VALID_TEMPLATE_TYPES:
        logger.error('Invalid email template_type: %s', template_type)
        return False

    if not settings.EMAIL_SERVICE_SECRET:
        logger.warning('EMAIL_SERVICE_SECRET not set — skipping email.')
        return False

    url = f'{settings.FRONTEND_URL.rstrip("/")}/api/emails/send'
    headers = {
        'Authorization': f'Bearer {settings.EMAIL_SERVICE_SECRET}',
        'Content-Type': 'application/json',
    }
    payload = {
        'type': template_type,
        'to': to,
        'props': props,
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=timeout)
    except requests.exceptions.Timeout:
        logger.error('Email service timeout (template=%s, to=%s)', template_type, to)
        return False
    except requests.exceptions.RequestException:
        logger.exception('Email service unreachable (template=%s, to=%s)', template_type, to)
        return False

    if response.status_code >= 400:
        logger.error(
            'Email service rejected request: %s %s (template=%s, to=%s)',
            response.status_code, response.text[:500], template_type, to,
        )
        return False

    logger.info('Email sent via frontend service: template=%s to=%s', template_type, to)
    return True