"""
URL map for the notifications app.

Mounted at /api/notifications/ in config/urls.py.
"""
from django.urls import path

from .views import (
    DeleteNotificationView,
    MarkAllReadView,
    MarkReadView,
    NotificationListView,
    PreferenceView,
    UnreadCountView,
    PushRegisterView,
    PushUnregisterView,
)

app_name = 'notifications'

urlpatterns = [
    path('', NotificationListView.as_view(), name='list'),
    path('unread-count/', UnreadCountView.as_view(), name='unread-count'),
    path('read-all/', MarkAllReadView.as_view(), name='read-all'),
    path('preferences/', PreferenceView.as_view(), name='preferences'),
    path('push/register/', PushRegisterView.as_view(), name='push-register'),
    path('push/unregister/', PushUnregisterView.as_view(), name='push-unregister'),
    path('<int:pk>/read/', MarkReadView.as_view(), name='mark-read'),
    path('<int:pk>/', DeleteNotificationView.as_view(), name='delete'),
]