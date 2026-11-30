import requests
from django.conf import settings
import logging

logger = logging.getLogger(__name__)

def send_email_via_nextjs(email_type: str, to_email: str, context: dict):
    """
    Sends a request to the Next.js email service to render and send an email.
    """
    url = f"{settings.FRONTEND_URL}/api/emails/send"
    headers = {
        "Authorization": f"Bearer {settings.EMAIL_SERVICE_SECRET}",
        "Content-Type": "application/json",
    }
    payload = {
        "type": email_type,
        "to": to_email,
        "props": context,
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=10)
        response.raise_for_status()
        logger.info(f"Email '{email_type}' sent to {to_email} via Next.js service")
        return True
    except requests.exceptions.RequestException as e:
        logger.error(f"Failed to send email '{email_type}' to {to_email}: {e}")
        return False