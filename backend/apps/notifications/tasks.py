@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def send_push_task(self, notification_id: int):
    from apps.notifications.models import Notification, NotificationPreference
    from apps.notifications.services.push import send_push_to_user

    notification = Notification.objects.filter(pk=notification_id).select_related('user', 'actor').first()
    if not notification:
        return {'ok': False, 'reason': 'not_found'}

    user = notification.user

    # Check user's push preference for this type
    pref = NotificationPreference.objects.filter(user=user).first()
    if pref:
        if notification.type == 'comment' and not pref.push_comments:
            return {'ok': True, 'skipped': 'pref'}
        if notification.type == 'letter' and not pref.push_letters:
            return {'ok': True, 'skipped': 'pref'}

    # Push data — deep-link payload
    data = {
        'type': notification.type,
        'link': notification.link,
        'notification_id': notification.id,
    }

    # Push title/body — already masked by the create_notification
    # helpers. The actor_info never appears in the push payload
    # (Expo push notifications can't mask per-viewer; the mask is
    # baked into the title/body by create_notification).
    send_push_to_user(
        user=user,
        title=notification.title,
        body=notification.body or '',
        data=data,
    )
    return {'ok': True}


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