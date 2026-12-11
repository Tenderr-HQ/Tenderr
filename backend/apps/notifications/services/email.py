"""
Email helpers — now delegate to the Next.js email service.

Templates live in frontend/emails/*.tsx. Django only provides the
template name and the props. See apps/notifications/services/email_client.py
for the transport layer.
"""
from django.conf import settings

from apps.notifications.services.email_client import send_email_via_frontend


def send_verification_email(user, token: str) -> None:
    link = f'{settings.FRONTEND_URL}/verify-email?token={token}'
    send_email_via_frontend(
        template_type='verify-email',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'verifyUrl': link,
        },
    )


def send_password_reset_email(user, token: str) -> None:
    link = f'{settings.FRONTEND_URL}/reset-password?token={token}'
    send_email_via_frontend(
        template_type='password-reset',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'resetUrl': link,
        },
    )


def send_welcome_email(user) -> None:
    send_email_via_frontend(
        template_type='welcome',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'appUrl': settings.FRONTEND_URL,
        },
    )


def send_login_alert_email(user, ip: str) -> None:
    send_email_via_frontend(
        template_type='login-alert',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'ipAddress': ip,
            'securityUrl': f'{settings.FRONTEND_URL}/settings/security/',
        },
    )


def send_digest_email(user, notifications: list[dict]) -> None:
    send_email_via_frontend(
        template_type='digest',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'notifications': notifications,
            'appUrl': settings.FRONTEND_URL,
        },
    )


def send_moderation_action_email(user, action: str, reason: str = '') -> None:
    send_email_via_frontend(
        template_type='moderation-action',
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'action': action,
            'reason': reason,
            'appUrl': settings.FRONTEND_URL,
        },
    )