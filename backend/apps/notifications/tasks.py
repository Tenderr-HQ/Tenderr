@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def send_push_task(self, notification_id: int):
    """
    Send a push notification for a new in-app notification.

    Called by create_notification() after the Notification row is
    committed. Delivery is async so the original request isn't blocked.
    """
    from apps.notifications.models import Notification, NotificationPreference, PushToken
    from apps.notifications.services.push import send_expo_push

    notification = Notification.objects.filter(pk=notification_id).select_related('user').first()
    if not notification:
        return {'ok': False, 'reason': 'not_found'}

    user = notification.user
    pref = NotificationPreference.objects.filter(user=user).first()

    # Check preference
    if pref:
        if notification.type == 'comment' and not pref.push_comments:
            return {'ok': True, 'skipped': 'pref'}
        if notification.type == 'letter' and not pref.push_letters:
            return {'ok': True, 'skipped': 'pref'}
        # moderation and system are always delivered
        if notification.type not in ('moderation', 'system'):
            return {'ok': True, 'skipped': 'pref'}

    # Get active tokens
    tokens = list(user.push_tokens.filter(is_active=True).values_list('token', flat=True))
    if not tokens:
        return {'ok': True, 'skipped': 'no_tokens'}

    # Build the push payload — MUST be privacy-safe
    payload = {
        'title': notification.title,   # already masked
        'body': notification.body or '',
        'data': {
            'type': notification.type,
            'link': notification.link,
            'notification_id': notification.id,
        },
        'sound': 'default',
    }

    # Send to all devices
    results = send_expo_push(tokens=tokens, payload=payload)

    # Handle invalid tokens
    for token, result in zip(tokens, results):
        if result.get('status') == 'error':
            error = result.get('details', {}).get('error')
            if error == 'DeviceNotRegistered':
                PushToken.objects.filter(token=token).update(is_active=False)

    return {'ok': True, 'sent': sum(1 for r in results if r.get('status') == 'ok')}


@shared_task
def cleanup_stale_push_tokens():
    """
    Deactivate push tokens that haven't been used in 60 days.
    Expo rotates tokens occasionally, and old ones accumulate.
    """
    from apps.notifications.models import PushToken
    from django.utils import timezone
    cutoff = timezone.now() - timezone.timedelta(days=60)
    updated = PushToken.objects.filter(
        is_active=True, last_used_at__lt=cutoff,
    ).update(is_active=False)
    return {'deactivated': updated}