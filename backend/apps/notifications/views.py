"""
Views for the notifications API.

All endpoints operate on `request.user` — no <user_id> or <username>
parameter exists anywhere in this file. A user cannot read, mark,
or delete someone else's notifications.

Endpoints:
    GET  /api/notifications/               → list (paginated)
    GET  /api/notifications/unread-count/  → {count: N} for the bell badge
    POST /api/notifications/<id>/read/     → mark one read
    POST /api/notifications/read-all/      → mark all read (optional `before`)
    DELETE /api/notifications/<id>/        → delete one
    GET/PATCH /api/notifications/preferences/ → email / push preferences
"""
import logging

from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import Notification, NotificationPreference
from apps.authentications.throttles import NotificationPollThrottle
from apps.notifications.permissions import IsOwner
from apps.notifications.serializers import (
    MarkAllReadSerializer,
    NotificationPreferenceSerializer,
    NotificationSerializer,
)
from apps.authentications.permissions import IsEmailVerified
logger = logging.getLogger(__name__)


# List + unread count
class NotificationListView(generics.ListAPIView):
    """
    GET /api/notifications/
    Paginated list of the current user's notifications, newest first.
    Optional ?unread=true filter.
    """
    throttle_classes = [NotificationPollThrottle]
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get_queryset(self):
        qs = Notification.objects.for_user(self.request.user).select_related('actor', 'user')
        if self.request.query_params.get('unread') in ('true', '1'):
            qs = qs.unread()
        return qs.order_by('-created_at')


class UnreadCountView(APIView):
    """
    GET /api/notifications/unread-count/
    Returns {"count": N}. The frontend polls this for the bell badge.
    Cheap query — uses the (user, is_read) index.
    """
    throttle_classes = [NotificationPollThrottle]
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def get(self, request):
        count = Notification.objects.for_user(request.user).unread().count()
        return Response({'count': count})


# Mark read
class MarkReadView(APIView):
    """
    POST /api/notifications/<id>/read/
    Idempotent — calling twice is fine.
    """
    permission_classes = [permissions.IsAuthenticated, IsOwner, IsEmailVerified]

    def post(self, request, pk):
        notification = Notification.objects.filter(pk=pk, user=request.user).first()
        if not notification:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=['is_read'])
        return Response({'is_read': True})


class MarkAllReadView(APIView):
    """
    POST /api/notifications/read-all/
    Optional body: {"before": "<ISO datetime>"} — only marks items
    created before that timestamp. Useful to avoid clearing a
    notification that arrived mid-request.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        serializer = MarkAllReadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        qs = Notification.objects.for_user(request.user).unread()
        before = serializer.validated_data.get('before')
        if before:
            qs = qs.filter(created_at__lt=before)

        updated = qs.update(is_read=True, )
        # NOTE: .update() does not call save(), so it is fast and safe.
        return Response({'marked_read': updated})


# Delete
class DeleteNotificationView(APIView):
    """
    DELETE /api/notifications/<id>/
    Hard delete. Notifications are not soft-deleted — they contain no
    audit-relevant information that isn't already on the content row.
    """
    permission_classes = [permissions.IsAuthenticated, IsOwner, IsEmailVerified]

    def delete(self, request, pk):
        notification = Notification.objects.filter(pk=pk, user=request.user).first()
        if not notification:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        notification.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# Preferences
class PreferenceView(APIView):
    """
    GET / PATCH /api/notifications/preferences/
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def _get(self):
        return NotificationPreference.objects.get_or_create_for_user(self.request.user)

    def get(self, request):
        pref = self._get()
        return Response(NotificationPreferenceSerializer(pref).data)

    def patch(self, request):
        pref = self._get()
        serializer = NotificationPreferenceSerializer(pref, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(NotificationPreferenceSerializer(pref).data)


class PushRegisterView(APIView):
    """
    POST /api/notifications/push/register/

    Register or update a push token for the current user.

    Handles:
      - New registration (first time this device is seen)
      - Token rotation (same installation_id, new Expo token)
      - Account switching (same installation_id, different user —
        the old user's token is deactivated)
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from apps.notifications.models import PushToken
        from apps.notifications.serializers import PushRegisterSerializer

        serializer = PushRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            # Deactivate any existing token for this installation
            # that belongs to a different user (account switching)
            PushToken.objects.filter(
                installation_id=data['installation_id'],
                is_active=True,
            ).exclude(user=request.user).update(is_active=False)

            token, created = PushToken.objects.update_or_create(
                token=data['token'],
                defaults={
                    'user': request.user,
                    'provider': data['provider'],
                    'platform': data['platform'],
                    'installation_id': data['installation_id'],
                    'device_name': data.get('device_name', ''),
                    'app_version': data.get('app_version', ''),
                    'is_active': True,
                },
            )

        return Response(
            {
                'id': token.id,
                'token': token.token,
                'is_active': token.is_active,
                'created': created,
            },
            status=201 if created else 200,
        )

class PushUnregisterView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        installation_id = request.data.get('installation_id')
        if not installation_id:
            return Response(
                {'detail': 'installation_id is required.'},
                status=400,
            )

        deleted, _ = PushToken.objects.filter(
            user=request.user,
            installation_id=installation_id,
        ).delete()

        return Response({'deleted': deleted}, status=200)