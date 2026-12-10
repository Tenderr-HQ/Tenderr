@shared_task
def expire_community_warnings_task():
    """
    Delete warnings older than 14 days that no longer contribute
    to an active suspension. Runs daily via Celery Beat.
    """
    from apps.communities.services.membership import expire_old_warnings
    deleted = expire_old_warnings()
    return {'deleted': deleted}