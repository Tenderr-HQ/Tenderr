"""
Expo push delivery.

Called by the Notification model's post_save signal (or by the
create_notification service) whenever a new notification is
created. Sends an Expo push message to all active devices for
the recipient.

The in-app Notification row is the source of truth — push delivery
is a side effect. If push fails, the in-app notification still
exists. If the user has push disabled, in-app still works.
"""
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

EXPO_PUSH_API = 'https://exp.host/--/api/v2/push/send'


def send_push_to_user(user, title: str, body: str, data: dict | None = None):
    """
    Send a push notification to all active devices of `user`.

    Args:
        user: User instance
        title: notification title (already masked — never contains
               identifying info for anonymous actors)
        body: notification body (already masked)
        data: optional dict of deep-link payload, e.g.
              {"type": "post", "id": "uuid"}

    Returns:
        number of devices that accepted the push (0 on error or
        no devices)
    """
    tokens = list(
        user.push_tokens.filter(is_active=True).values_list('token', flat=True)
    )
    if not tokens:
        return 0

    # Expo accepts up to 100 messages per batch
    messages = [
        {
            'to': token,
            'sound': 'default',
            'title': title,
            'body': body,
            'data': data or {},
            'channelId': 'default',
        }
        for token in tokens
    ]

    try:
        response = requests.post(
            EXPO_PUSH_API,
            json=messages,
            headers={
                'Accept': 'application/json',
                'Content-Type': 'application/json',
            },
            timeout=10,
        )
        response.raise_for_status()
        result = response.json()
    except Exception:
        logger.exception('Expo push send failed for user=%s', user.id)
        return 0

    # Handle receipts — Expo returns per-token results
    # A token marked "DeviceNotRegistered" should be deactivated
    sent = 0
    for i, receipt in enumerate(result.get('data', [])):
        status = receipt.get('status')
        if status == 'ok':
            sent += 1
        elif status == 'error':
            error = receipt.get('details', {}).get('error')
            if error == 'DeviceNotRegistered':
                # The user uninstalled the app — deactivate the token
                token = tokens[i]
                user.push_tokens.filter(token=token).update(is_active=False)
                logger.info('Deactivated invalid push token for user=%s', user.id)
    return sent