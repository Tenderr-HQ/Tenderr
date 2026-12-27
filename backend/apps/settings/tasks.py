@shared_task
def build_export_task(user_id: int):
    """
    Build and email the user's data export.
    
    Generates a JSON file containing all the user's data:
    - Profile
    - Settings
    - Posts (with their public/private status)
    - Comments
    - Letters (with masked sender info)
    - Reactions
    - Companions
    - Stand With
    - Notifications
    - Community memberships
    """
    import json
    from django.core.files.base import ContentFile
    from django.core.files.storage import default_storage
    from django.core.mail import send_mail
    
    user = User.objects.get(pk=user_id)
    
    # Collect all the data
    data = {
        'exported_at': timezone.now().isoformat(),
        'user': {
            'id': str(user.id),
            'email': user.email,
            'username': user.username,
            'display_name': user.display_name,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'bio': user.bio,
            'date_joined': user.date_joined.isoformat(),
            'email_verified_at': user.email_verified_at.isoformat() if user.email_verified_at else None,
        },
        'settings': {
            'privacy': {
                'is_profile_private': user.app_settings.is_profile_private if hasattr(user, 'app_settings') else False,
                # ...
            },
            # ...
        },
        'posts': [
            {
                'id': str(p.id),
                'content': p.content,
                'is_anonymous': p.is_anonymous,
                'category': p.category,
                'intent': p.intent,
                'created_at': p.created_at.isoformat(),
            }
            for p in user.posts.all()
        ],
        'comments': [
            {
                'id': str(c.id),
                'post_id': str(c.post_id),
                'content': c.content,
                'is_anonymous': c.is_anonymous,
                'created_at': c.created_at.isoformat(),
            }
            for c in user.comments.all()
        ],
        # ... letters, reactions, notifications, community memberships ...
    }
    
    # Save as JSON file to Cloudinary
    export_json = json.dumps(data, indent=2, default=str)
    filename = f'exports/user_{user.id}_{timezone.now().strftime("%Y%m%d_%H%M%S")}.json'
    file_path = default_storage.save(filename, ContentFile(export_json.encode('utf-8')))
    download_url = default_storage.url(file_path)
    
    # Email the download link
    send_email_via_frontend(
        template_type='data-export',  # ← new template
        to=user.email,
        props={
            'userName': user.display_name or user.username,
            'downloadUrl': download_url,
            'expiresAt': (timezone.now() + timezone.timedelta(days=7)).isoformat(),
        },
    )
    
    # Schedule file deletion after 7 days
    # (implement a cleanup task or use Cloudinary's lifecycle policy)
    
    return {'ok': True, 'url': download_url}