1. Native mobile authentication
Confirmed — fully supported
Your Django backend already issues JWT tokens in the JSON response. The mobile app uses them directly.

The endpoints
Base URL:

Production:
https://tenderr.onrender.com/api/
 (or your custom API domain if you set one)

The mobile app does not go through /api/proxy/ — that's a Next.js-only path.

Registration
http
POST /api/auth/register/
Content-Type: application/json

{
  "full_name": "Ada Lovelace",
  "username": "ada_lovelace",
  "email": "ada@example.com",
  "password": "Str0ng!Passw0rd",
  "password_confirm": "Str0ng!Passw0rd"
}
Response — 201 Created:

json
{
  "user": {
    "id": "uuid",
    "email": "ada@example.com",
    "username": "ada_lovelace",
    "display_name": "Ada Lovelace",
    "full_name": "Ada Lovelace",
    "is_verified_admin": false,
    "is_profile_private": false,
    "is_email_verified": false
  },
  "access": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "email_verification_required": true
}
Errors:

400 — validation errors (duplicate email, weak password, etc.) — response has field-level errors

429 — throttle exceeded (10 registrations/hour per IP)

Login
http
POST /api/auth/login/
Content-Type: application/json

{
  "email": "ada@example.com",
  "password": "Str0ng!Passw0rd"
}
Response — 200 OK:

json
{
  "user": { /* same shape as registration */ },
  "access": "eyJ...",
  "refresh": "eyJ..."
}
Errors:

400 — invalid credentials ({"detail": "Invalid email or password."})

400 — disabled account ({"detail": "This account is disabled."})

429 — throttle exceeded (20 logins/hour per IP)

Token refresh
http
POST /api/auth/refresh/
Content-Type: application/json

{
  "refresh": "eyJ...refresh_token..."
}
Response — 200 OK:

json
{
  "access": "eyJ...new_access...",
  "refresh": "eyJ...new_refresh..."
}
Important — token rotation: ROTATE_REFRESH_TOKENS = True in settings. Every refresh call returns a new refresh token and blacklists the old one. The mobile app must:

Store the new refresh token.

Discard the old refresh token.

Use the new one for the next refresh.

If you don't replace the stored refresh token, the next refresh will 401 with "Token is blacklisted."

Errors:

401 — invalid/expired/blacklisted refresh token

Logout
http
POST /api/auth/logout/
Authorization: Bearer eyJ...access_token...
Content-Type: application/json

{
  "refresh": "eyJ...refresh_token..."
}
Response — 200 OK:

json
{
  "detail": "Logged out."
}
Behavior: blacklists the provided refresh token. The access token remains valid until its 30-minute lifetime expires (JWT stateless), but no new access tokens can be minted from the blacklisted refresh.

Mobile must call this on logout — otherwise the refresh token remains valid for 14 days.

OAuth (Google/Apple)
http
POST /api/auth/oauth/
Content-Type: application/json

{
  "provider": "google" | "apple",
  "id_token": "<provider's id token>"
}
Response — 200 OK: same as login (user + access + refresh).

Errors:

400 — invalid token, unsupported provider

429 — throttle exceeded (60/hour)

Mobile usage:

Google: use expo-auth-session with Google's OAuth flow. On success, get the id_token from the Google response. POST it to /api/auth/oauth/.

Apple: use expo-apple-authentication AppleAuthentication.signInAsync(). On success, credential.identityToken is the id_token. POST it.

Email verification
Verification is mandatory. Unverified users cannot access protected endpoints.

Verify the token from the email link:

http
POST /api/auth/email/verify/
Content-Type: application/json

{
  "token": "<token from the verification email>"
}
Response — 200 OK: {"detail": "Email verified."}

Resend the verification email:

http
POST /api/auth/email/resend/
Authorization: Bearer eyJ...access_token...
Response — 204 No Content (or 200 {"detail": "Already verified."} if already verified)

Throttle: 5 resends/hour per authenticated user.

Enforcement: the backend returns 403 with {"detail": "Please verify your email address before continuing. Check your inbox for the verification link."} for any protected endpoint when email_verified_at IS NULL. The mobile app must handle this by redirecting to the verification screen.

Password reset
Request a reset email:

http
POST /api/auth/password/reset/
Content-Type: application/json

{"email": "ada@example.com"}
Response — 200 OK: {"detail": "If that email exists, a reset link has been sent."} (always 200, prevents enumeration)

Confirm the reset:

http
POST /api/auth/password/reset/confirm/
Content-Type: application/json

{
  "token": "<token from reset email>",
  "new_password": "NewStr0ng!Password",
  "new_password_confirm": "NewStr0ng!Password"
}
Response — 200 OK: {"detail": "Password updated. Please log in again."}

Behavior on success: all outstanding refresh tokens are invalidated. The user must log in again.

Token lifetimes
Token	Lifetime	Config
Access	30 minutes	SIMPLE_JWT.ACCESS_TOKEN_LIFETIME
Refresh	14 days	SIMPLE_JWT.REFRESH_TOKEN_LIFETIME
Refresh behavior:

ROTATE_REFRESH_TOKENS = True — each refresh returns a new refresh token

BLACKLIST_AFTER_ROTATION = True — old refresh tokens are blacklisted on rotation

UPDATE_LAST_LOGIN = True — User.last_login is updated on refresh

Session management for mobile
Multiple devices — supported. Each login creates a separate refresh token. A user can be logged in on iOS, Android, and web simultaneously. Each device has its own refresh token.

Logout on one device doesn't affect others — only the specific refresh token passed to /logout/ is blacklisted.

"Logout everywhere" — not currently exposed as an endpoint. Add this if needed:

python
# apps/authentications/views.py — new view

class LogoutAllView(APIView):
    """POST /api/auth/logout-all/ — invalidate all refresh tokens for the current user."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
        OutstandingToken.objects.filter(user=request.user).delete()
        return Response({'detail': 'All sessions logged out.'})
Wire it at /api/auth/logout-all/. Mobile "log out of all devices" calls this.

Session restoration
On app launch:

Read refresh token from keychain.

Call POST /api/auth/refresh/ with the stored refresh token.

If 200: store new access + refresh. App is authenticated.

If 401: refresh token expired or blacklisted. Clear keychain, show login screen.

Alternative: call GET /api/accounts/me/ with the access token first. If 200, the user is authenticated without needing to refresh. If 401, call refresh.

Cross-device verification: GET /api/accounts/me/ returns is_email_verified that reflects the current DB state. If the user verified on another device, the mobile app sees it on the next /me/ call without needing to log in again.

Session revocation after password change: refresh tokens are invalidated. If the user changes password on another device, the mobile app's next refresh call returns 401 → forces re-login.

Session revocation after account deactivation: User.is_active = False. Any request with an access token immediately 401s (JWT auth checks is_active). Refresh calls fail with 401.

2. API documentation
I've previously provided exhaustive documentation for every endpoint across our conversations. For mobile, the contract is identical — the mobile app calls the same /api/* endpoints but passes Authorization: Bearer <token> instead of relying on cookies.

Auth pattern for mobile
Every authenticated request:

http
Authorization: Bearer <access_token>
The web app uses cookies through a proxy. The mobile app uses Bearer headers directly. Both work on the same backend — the backend doesn't care which approach the client uses, as long as the token is valid.

Response envelope for paginated endpoints
Every paginated endpoint returns:

json
{
  "count": 47,
  "next": "https://tenderr.onrender.com/api/posts/?page=2",
  "previous": null,
  "results": [ /* items */ ]
}
next and previous are absolute URLs pointing at the API. For mobile, either:

Use them directly (they include the correct host)

Or extract the page query param and call your own pagination

Error format
DRF field errors:

json
{
  "email": ["This field is required."],
  "password": ["Password too short."]
}
DRF detail errors:

json
{
  "detail": "Not found."
}
Validation errors on business rules:

json
{
  "detail": "You cannot send a letter to yourself."
}
Throttle errors (429):

json
{
  "detail": "Request was throttled. Expected available in 3420 seconds."
}
Header: Retry-After: 3420

Rate limits — reference table
Scope	Rate	Applies to
anon	60/hour	Unauthenticated users — all endpoints
user	1000/day	Authenticated users — general
register	10/hour	POST /api/auth/register/
login	20/hour	POST /api/auth/login/
password_reset	5/hour	POST /api/auth/password/reset/
oauth	60/hour	POST /api/auth/oauth/
report_submit	30/hour	POST /api/moderation/reports/
post_create	30/hour	POST /api/posts/create/
comment_create	100/hour	POST /api/posts/<id>/comments/create/
letter_send	20/hour	POST /api/posts/<id>/letters/
community_post_create	30/hour	POST /api/communities/<slug>/posts/create/
discussion_message_create	200/hour	POST /api/communities/discussions/<id>/messages/create/
Mobile-specific rate concerns:

Session restoration (POST /api/auth/refresh/, GET /api/accounts/me/) — falls under the user 1000/day scope. A mobile app that restores on every launch and refreshes every 30 minutes can hit this. See Section 8 for the fix.

Foreground refresh (when the app comes to foreground) — same concern.

Pagination — every page of the feed is a request. 100 pages = 100 requests against the user scope. See Section 8.

Notification retrieval — GET /api/notifications/, /unread-count/ — polled frequently. See Section 8.

For now: the mobile app should be conservative — refresh tokens proactively (before 30 min), batch notification polling (every 60s not every 5s), and cache aggressively. Section 8 has the concrete fixes.

Endpoints by category
Full documentation is in our previous messages. Quick index:

Auth — /api/auth/{register,login,logout,refresh,oauth,email/verify,email/resend,password/reset,password/reset/confirm}/

Accounts — /api/accounts/{me,me/username,me/avatar,me/avatar/history,me/deactivate,me/sessions,me/stand-with,me/companions,me/companions/pending,search,profile/<username>,profile/<username>/posts,<username>/stand-with,<username>/companion,<username>/block,blocks,companions/<id>/<action>,companions/<id>/cancel}/

Posts — /api/posts/{,mine,explore/search,explore/top-topics,explore/topics,explore/communities,explore/users,create,<id>,saved,<id>/react,<id>/save,<id>/letters,letters/inbox,letters/<id>/read,<id>/comments,<id>/comments/create,comments/<id>/replies}/

Communities — /api/communities/{,hub,me,<slug>,<slug>/join,<slug>/leave,<slug>/posts,<slug>/posts/create,<slug>/posts/<id>/delete,<slug>/posts/<id>/pin,posts/<id>,posts/<id>/approve,posts/<id>/reject,posts/<id>/comments,posts/<id>/comments/create,posts/comments/<id>/remove,<slug>/discussions,<slug>/discussions/create,discussions/<id>,discussions/<id>/close,discussions/<id>/messages,discussions/<id>/messages/create,discussions/messages/<id>/delete,<slug>/members/<id>/warn,<slug>/members/<id>/suspend,<slug>/members/<id>/unsuspend,<slug>/members/<id>/remove,<slug>/moderators/assign,<slug>/moderators/remove,<slug>/admins/assign,<slug>/manage/members,<slug>/manage/members/<id>/warnings,<slug>/manage/analytics}/

Moderation — /api/moderation/{reports,queue/flags,queue/reports,flags/<id>/resolve,reports/<id>/resolve,content/<type>/<id>/status}/

Notifications — /api/notifications/{,unread-count,read-all,preferences,<id>/read,<id>}/

Settings — /api/settings/{account,privacy,notifications,security,appearance,language,data-storage,data-storage/export,data-storage/delete,help}/

One important note about user IDs
User IDs are UUIDs (strings), not integers. Every endpoint that references a user takes a username (string) or user_id (UUID string). Never assume integer.

Companion IDs, however, are integers — the id field on a Companion row is an AutoField. When calling /api/accounts/companions/<id>/accept/, use the integer id from the response, not the user's UUID.

3. Native push notifications
Status: needs new work (~1 week of backend).

Your backend has the notification model and the notification record creation. It does not have push delivery infrastructure. Here's what needs to be built:

3.1 — Push token model
New model in apps/notifications/models.py:

python
class PushToken(models.Model):
    """
    A single device's Expo push token for one user.
    One user can have many push tokens (one per device).

    Token lifecycle:
      - Created on device registration (login or explicit register)
      - Updated when Expo rotates the token
      - Deleted on logout
      - Deleted automatically when Expo reports the token invalid
        (e.g. app uninstalled) — this is handled by a periodic cleanup task
    """
    PROVIDERS = [('expo', 'Expo'), ('fcm', 'FCM'), ('apns', 'APNs')]

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        'accounts.User', on_delete=models.CASCADE, related_name='push_tokens',
    )
    provider = models.CharField(max_length=10, choices=PROVIDERS, default='expo')
    token = models.CharField(max_length=255, unique=True)
    device_id = models.CharField(
        max_length=255, blank=True,
        help_text='Stable device identifier from expo-application or React Native.',
    )
    device_name = models.CharField(max_length=100, blank=True)
    os = models.CharField(max_length=20, blank=True)   # ios / android
    app_version = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    last_used_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications_push_token'
        indexes = [
            models.Index(fields=['user', 'is_active']),
            models.Index(fields=['token']),
        ]

    def __str__(self):
        return f'{self.provider}:{self.token[:16]}… ({self.user_id})'
3.2 — Push endpoints
New views in apps/notifications/views.py:

Register a device:

http
POST /api/notifications/push/register/
Authorization: Bearer <token>
Content-Type: application/json

{
  "provider": "expo",
  "token": "ExponentPushToken[xxx]",
  "device_id": "device-abc-123",
  "device_name": "iPhone 15 Pro",
  "os": "ios",
  "app_version": "1.0.0"
}
Response — 201 Created: {"id": 42, "is_active": true}

Behavior: if a token with the same token exists, updates it (not duplicate). If a token with the same (user, device_id) exists with a different token, replaces it — this handles token rotation.

Unregister a device:

http
DELETE /api/notifications/push/<token_id>/
Authorization: Bearer <token>
Unregister all my devices (on logout):

http
DELETE /api/notifications/push/all/
Authorization: Bearer <token>
List my devices:

http
GET /api/notifications/push/
Authorization: Bearer <token>
Response: paginated list of push tokens for the current user (never exposes other users' tokens).

3.3 — Push delivery service
Create apps/notifications/services/push.py:

python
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
3.4 — Hook push delivery into create_notification
Add to apps/notifications/services/create.py:

python
def create_notification(
    *,
    user,
    actor=None,
    type: str,
    title: str,
    body: str = '',
    link: str = '',
    target_is_anonymous: bool = True,
) -> Notification | None:
    # ... existing checks ...

    notification = Notification.objects.create(
        user=user,
        actor=actor,
        type=type,
        title=title,
        body=body,
        link=link,
        target_is_anonymous=target_is_anonymous,
    )

    # Send push asynchronously — never block the request
    _send_push_for_notification(notification)
    return notification


def _send_push_for_notification(notification):
    """
    Push delivery for a notification.

    - Skips if the user has push disabled for this type
    - Skips if the content is not visible yet (moderation pending)
    - Uses a Celery task so the API request doesn't block
    """
    from apps.notifications.tasks import send_push_task
    try:
        send_push_task.delay(notification.id)
    except Exception:
        logger.exception('Failed to enqueue push task for notification %s', notification.id)
Create the task:

python
# apps/notifications/tasks.py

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
3.5 — Anonymity in push payloads
Critical: the push notification title and body must never contain identifying information for anonymous actors.

Your create_notification helpers already build titles from static templates like "New comment on your post" — they don't include the actor's username. The push payload inherits this safety automatically.

Do not add actor identity to the push data payload either — the mobile app should fetch the full notification from /api/notifications/<id>/ (or from the list) if it needs the actor info. The push is just a "hey, open the app" signal.

The mobile app's push handler should:

Receive the push (title, body, data).

Show a local notification banner (using expo-notifications's default).

On tap, deep-link to the content based on data.link or data.type.

Never display actor_info in the push notification itself, even for public actors. The push notification appears on the lock screen — visible to anyone nearby. The notification's full context (including actor) is available when they open the app.

3.6 — Token cleanup
Add a Celery Beat task:

python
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
Add to CELERY_BEAT_SCHEDULE:

python
'cleanup-stale-push-tokens': {
    'task': 'apps.notifications.tasks.cleanup_stale_push_tokens',
    'schedule': 60.0 * 60 * 24 * 7,  # weekly
},
3.7 — What mobile must do
The frontend team's mobile app needs:

typescript
// Mobile app — register the device after login
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

async function registerPushToken(accessToken: string) {
  if (!Device.isDevice) return; // push only on physical devices

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return;

  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId: '<your-expo-project-id>',
  });

  await fetch('https://tenderr.onrender.com/api/notifications/push/register/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      provider: 'expo',
      token: tokenData.data,
      device_id: Device.osBuildId || Device.deviceName,
      device_name: Device.deviceName,
      os: Platform.OS, // 'ios' or 'android'
      app_version: '1.0.0',
    }),
  });
}

// On logout — unregister the device
async function unregisterPushToken(accessToken: string) {
  await fetch('https://tenderr.onrender.com/api/notifications/push/all/', {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${accessToken}` },
  });
}
Push notification handling:

typescript
// Set the notification handler for foreground notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Listen for notification taps
Notifications.addNotificationResponseReceivedListener((response) => {
  const data = response.notification.request.content.data;
  // data.type — notification type
  // data.link — relative URL like "/posts/abc-123/"
  // Navigate to the appropriate screen
  navigateFromPushData(data);
});
4. Deep linking
Status: needs minor backend changes (~2 days).

Your backend currently sends emails and in-app notifications with links like /posts/<id>/, /verify-email?token=..., /communities/<slug>/, etc. These links work on web. For mobile deep linking, they need to be recognized by the mobile app.

Approach — Universal Links / App Links
URL scheme:
https://ornder.com/*
 (your main domain)

The backend needs to serve two files at the domain root:

https://ornder.com/.well-known/apple-app-site-association
 (Apple Universal Links):

json
{
  "applinks": {
    "apps": [],
    "details": [
      {
        "appID": "TEAMID.com.ornder.app",
        "paths": [
          "/verify-email",
          "/reset-password",
          "/posts/*",
          "/profile/*",
          "/communities/*",
          "/communities/posts/*",
          "/communities/discussions/*",
          "/notifications",
          "/notifications/*",
          "/letters/*",
          "/feed",
          "/explore",
          "/saved",
          "/settings/*"
        ]
      }
    ]
  }
}
https://ornder.com/.well-known/assetlinks.json
 (Android App Links):

json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.ornder.app",
      "sha256_cert_fingerprints": ["AA:BB:CC:..."]
    }
  }
]
Where to serve these files: These need to be served from the frontend domain (
ornder.com
) — not from Django (
tenderr.onrender.com
). The frontend team handles them. Django doesn't need to change.

Backend changes needed
Just one: the links in emails and notifications should use FRONTEND_URL as the base (already do — f'{settings.FRONTEND_URL}/verify-email?token={token}' in the email service).

Verify the link format:

Email	Link format	Works on mobile?
Verification
https://ornder.com/verify-email?token=
<token>	✅ Universal Link opens mobile app
Password reset
https://ornder.com/reset-password?token=
<token>	✅ Universal Link
Welcome
https://ornder.com/
✅
Notifications in-app have link fields like /posts/<id>/. When the mobile app renders the notification and the user taps it:

typescript
// The mobile app handles relative links
import * as Linking from 'expo-linking';

async function openNotification(link: string) {
  // link is "/posts/abc-123/"
  const url = `${API_BASE_HOST}${link}`; // "https://ornder.com/posts/abc-123/"
  await Linking.openURL(url);
}
The Universal Link config routes
https://ornder.com/posts/*
 → mobile app. If the app isn't installed, it opens in the browser (fallback).

Fallback when mobile app isn't installed
Universal Links / App Links automatically fall back to the website when the mobile app isn't installed. This is a platform feature — you don't need to implement it. As long as the website handles the same paths, the user lands on the web version.

Verify your website handles these paths:

/verify-email?token=... — yes (frontend already implements)

/reset-password?token=... — yes

/posts/<id>/ — yes (feed detail page)

/profile/<username>/ — yes

/communities/<slug>/ — yes

/communities/posts/<id>/ — yes (if it exists — check)

/communities/discussions/<id>/ — yes

/notifications — yes

/letters/<id>/ — check if it exists

If any of these pages don't exist on the website, the mobile app's deep link will fall through to a 404 for users who don't have the app installed. Fix those pages on the web first.

Deep link — how the mobile app handles it
typescript
// app/_layout.tsx (Expo Router)
import * as Linking from 'expo-linking';

export default function RootLayout() {
  const url = Linking.useURL();

  useEffect(() => {
    if (!url) return;
    // Parse https://ornder.com/posts/abc-123/ → /posts/abc-123/
    const { path } = Linking.parse(url);
    // Route to the appropriate screen
  }, [url]);
}
Expo Router handles most of this automatically with file-based routing. Configure the scheme in app.json to match.

5. Social authentication
Status: supported with two small caveats.

Your backend verifies Google and Apple ID tokens in apps/authentications/services/google.py and apple.py. The endpoints work.

Google — supported
The mobile app uses expo-auth-session (or @react-native-google-signin/google-signin) to complete Google's OAuth flow on the device. The provider returns an id_token. POST it to:

http
POST /api/auth/oauth/
Content-Type: application/json

{
  "provider": "google",
  "id_token": "eyJ..."
}
Caveat 1 — client ID. The Google token is issued for a specific OAuth client ID. Your backend's GOOGLE_CLIENT_ID is configured for the web client. The mobile app will use a different client ID (iOS and Android each have their own).

Backend fix needed: accept a client_id in the request body and validate the token against the correct client ID:

python
# apps/authentications/services/google.py — update verify_google_token

def verify_google_token(id_token_str: str, audience: str | None = None) -> dict:
    """
    Verify a Google id_token.

    `audience` is the client_id the token was issued for. If None,
    falls back to settings.GOOGLE_CLIENT_ID (web client).
    """
    expected_audience = audience or settings.GOOGLE_CLIENT_ID
    try:
        info = google_id_token.verify_oauth2_token(
            id_token_str,
            google_requests.Request(),
            expected_audience,
        )
    except ValueError as exc:
        raise ValidationError({'id_token': f'Invalid Google token: {exc}'})
    # ... rest ...
And update OAuthSerializer to accept optional client_id:

python
class OAuthSerializer(serializers.Serializer):
    provider = serializers.ChoiceField(choices=['google', 'apple'])
    id_token = serializers.CharField()
    client_id = serializers.CharField(required=False, allow_blank=True)
Then OAuthLoginView passes client_id to verify_google_token. This way mobile can use its own iOS/Android client IDs.

Caveat 2 — Apple. Same issue. Apple's id_token has an aud claim matching the client ID. Your backend's APPLE_CLIENT_ID is configured for the web Services ID (com.ornder.web). The mobile app's Apple token will have aud =
com.ornder.app
 (iOS bundle ID).

Backend fix: validate Apple tokens against any of the configured Apple client IDs (web Services ID + iOS bundle ID). Add to base.py:

python
APPLE_CLIENT_IDS = [
    _get_env('APPLE_CLIENT_ID_WEB', default='com.ornder.web'),
    _get_env('APPLE_CLIENT_ID_IOS', default='com.ornder.app'),
    _get_env('APPLE_CLIENT_ID_ANDROID', default='com.ornder.android'),
]
Update verify_apple_token to accept any of them as aud:

python
def verify_apple_token(id_token_str: str) -> dict:
    # ... decode ...
    payload = jwt.decode(
        id_token_str,
        public_key,
        algorithms=['RS256'],
        audience=settings.APPLE_CLIENT_IDS,   # ← pass a list
        issuer='https://appleid.apple.com',
    )
    # ... rest ...
PyJWT accepts a list for audience — the token just needs to match one of them.

Account linking
If a mobile user signs in with Google using the same email as their web account:

The Google token contains the email.

Backend finds the existing user by email.

Creates an OAuthAccount row linking the Google UID to that user.

Returns tokens for that user.

This already works — it's how the web OAuth flow works too. No changes needed for account linking itself.

What the mobile app needs to do
Google:

typescript
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
  clientId: Platform.select({
    ios: 'IOS_CLIENT_ID.apps.googleusercontent.com',
    android: 'ANDROID_CLIENT_ID.apps.googleusercontent.com',
    default: 'WEB_CLIENT_ID.apps.googleusercontent.com',
  }),
});

async function signInWithGoogle() {
  const result = await promptAsync();
  if (result?.type === 'success') {
    const idToken = result.params.id_token;
    const response = await fetch('https://tenderr.onrender.com/api/auth/oauth/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        id_token: idToken,
        client_id: Platform.select({
          ios: 'IOS_CLIENT_ID',
          android: 'ANDROID_CLIENT_ID',
        }),
      }),
    });
    // Handle response
  }
}
Apple:

typescript
import * as AppleAuthentication from 'expo-apple-authentication';

async function signInWithApple() {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  const response = await fetch('https://tenderr.onrender.com/api/auth/oauth/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'apple',
      id_token: credential.identityToken,
    }),
  });
  // Handle response
}
Requirements from the frontend team:

Register an iOS OAuth client in Google Cloud Console (with your iOS bundle ID)

Register an Android OAuth client (with SHA-1 fingerprint)

Register an Android App Link for Apple (Apple requires it if you support Android Apple Sign In)

6. Media uploads
Status: supported — Cloudinary handles React Native multipart.

The endpoints
Endpoint	Field name	Max size
POST /api/accounts/me/avatar/	avatar	5 MB
POST /api/communities/<slug>/posts/create/	media	50 MB
POST /api/communities/<slug>/posts/create/	media (image or video)	50 MB
Accepted file types
Avatar (images only):

image/jpeg

image/png

image/webp

Minimum dimensions: 64×64

Maximum dimensions: 4096×4096

Community post media (image or video):

Images: image/jpeg, image/png, image/webp, image/gif

Videos: video/mp4, video/webm, video/quicktime

Request format
Multipart form data. Field name matters:

Avatar:

http
POST /api/accounts/me/avatar/
Authorization: Bearer <token>
Content-Type: multipart/form-data; boundary=...

--boundary
Content-Disposition: form-data; name="avatar"; filename="profile.jpg"
Content-Type: image/jpeg

<binary data>
--boundary--
Community post with media:

http
POST /api/communities/<slug>/posts/create/
Authorization: Bearer <token>
Content-Type: multipart/form-data; boundary=...

--boundary
Content-Disposition: form-data; name="kind"

post
--boundary
Content-Disposition: form-data; name="content"

Post content here
--boundary
Content-Disposition: form-data; name="is_anonymous"

false
--boundary
Content-Disposition: form-data; name="media"; filename="video.mp4"
Content-Type: video/mp4

<binary data>
--boundary--
React Native upload
React Native's FormData handles file uploads natively:

typescript
async function uploadAvatar(accessToken: string, imageUri: string) {
  const formData = new FormData();
  formData.append('avatar', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'avatar.jpg',
  } as any);  // React Native FormData accepts this shape

  const response = await fetch(
    'https://tenderr.onrender.com/api/accounts/me/avatar/',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        // NOTE: Do NOT set Content-Type — fetch sets it automatically
        // including the boundary. Setting it manually breaks multipart.
      },
      body: formData,
    },
  );
  return response.json();
}
Critical: do not set Content-Type: multipart/form-data manually. React Native's fetch sets it with the correct boundary. If you set it manually without a boundary, the upload fails with 400.

Alternatively with axios:

typescript
const formData = new FormData();
formData.append('avatar', {
  uri: imageUri,
  type: 'image/jpeg',
  name: 'avatar.jpg',
} as any);

await apiClient.post('/accounts/me/avatar/', formData, {
  headers: {
    'Content-Type': 'multipart/form-data',   // axios handles the boundary
    'Authorization': `Bearer ${accessToken}`,
  },
});
Axios handles the multipart boundary properly. Use whichever fits your API client.

Response formats
Avatar upload — 201:

json
{
  "id": "uuid",
  "url": "https://res.cloudinary.com/your-cloud/image/upload/.../avatar.jpg",
  "size_bytes": 45678,
  "width": 256,
  "height": 256,
  "is_current": true,
  "created_at": "2026-12-15T..."
}
Community post with media — 201:

json
{
  "id": "uuid",
  "kind": "post",
  "title": "",
  "content": "...",
  "media_url": "https://res.cloudinary.com/your-cloud/.../media.mp4",
  "media_type": "video",
  "is_admin_post": false,
  "is_pinned": false,
  "is_archived": false,
  "is_anonymous": false,
  "author_info": { /* ... */ },
  "status": "approved",
  "created_at": "2026-12-15T..."
}
Validation errors
400 with field-level errors:

json
{
  "media": ["File too large. Max 50 MB."]
}
json
{
  "avatar": ["Uploaded image is not valid."]
}
json
{
  "media": ["Unsupported image format: BMP."]
}
One caveat — video processing
Cloudinary processes videos asynchronously for some transformations. For raw uploads, they're available immediately. Your current setup stores the raw file with no transformations — videos are returned as-is. This works for mobile.

If you later add video transcoding (e.g. to H.264 for iOS compatibility), the response media_url might not be immediately available. Currently not an issue — raw videos work.

7. Privacy and security
Status: fully enforced by Django — confirmed.

The backend has no concept of "web vs mobile." Every privacy rule is enforced at the Django layer, regardless of client:

Anonymous posts/comments/replies/letters: is_anonymous=True → API returns author_info.type = "anonymous", no username/avatar. Only the backend DB knows the real actor. The mobile app cannot access this — the serializer never exposes it.

Private profiles: is_profile_private=True → PublicProfileView returns PrivateUserSerializer (stub) unless the viewer is the owner. Mobile gets the same stub.

Blocked users: Block rows → the blocked user cannot see the blocker's content anywhere. Same for mobile.

Community permissions: CommunityMembership.role controls admin/moderator/member. Same for mobile.

Moderation staff: is_staff=True required for moderation endpoints. Same for mobile.

One critical detail: the author_info masking happens in the serializer — the raw HTTP response never contains the actor's real identity for anonymous content. Even if the mobile app ignores author_info.type, the username/avatar fields are null. There's no way for the mobile app to reveal an identity the backend has decided to hide.

This is by design and already correct.

What this means for the frontend team
The mobile app can trust author_info.type === 'anonymous' — it's authoritative.

No need for mobile to add its own masking logic. Just render based on the backend's response.

Deep links, push notifications, and API responses all use the same masking. The mobile app doesn't need to be defensive.

8. Rate limiting
Status: needs mobile-specific scopes (~2 days).

The current rate limits were designed for a web app that calls the API occasionally. A mobile app that:

Restores sessions on app launch (every launch → 1 refresh call)

Refreshes tokens proactively (every 25 minutes → 1 refresh)

Fetches notifications on foreground (every foreground → 1 call)

Paginates long feeds (10-50 requests per session)

...will hit the user: 1000/day limit much sooner than the web app.

The specific problem
Mobile behavior	Requests per user per day
20 app launches × 1 session restore	20
20 app launches × 1 token refresh	20
50 foreground transitions × 1 notification poll	50
1 hour of browsing × 100 feed/notification requests	100
10 paginated reads per session × 20 sessions	200
Total	~400/day under light use
Heavy use (4+ hours/day)	~1,500/day — hits the limit
The user: 1000/day scope will exhaust for active mobile users.

The fix — dedicated mobile-friendly scopes
Add to config/settings/base.py:

python
REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'].update({
    # ── Mobile-optimized scopes ──────────────────────────────
    # Session restoration, token refresh, /me/ — called on every
    # app launch and every 25 minutes. Needs to be generous.
    'auth_refresh': '500/hour',
    'auth_me': '2000/day',

    # Notification retrieval — polled on foreground and periodically
    'notification_poll': '500/hour',

    # Reads — feed, comments, profiles, communities
    'read': '5000/day',

    # Standalone health check (if needed)
    'health': 'unlimited',

    # ── Existing scopes stay ─────────────────────────────────
    # Write endpoints keep their strict limits
})
Apply them to the relevant views. This is a per-view class change — no behavior change for web (web also benefits from the higher limits), but mobile gets its needed headroom.

Retry-After behavior
DRF's throttler returns Retry-After in seconds when a 429 is returned. The mobile app must respect it:

typescript
async function apiRequest(url: string, options: RequestInit = {}) {
  const response = await fetch(url, options);

  if (response.status === 429) {
    const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
    console.warn(`Rate limited. Retry in ${retryAfter}s`);
    // Wait and retry, or show a "please wait" message
    await new Promise(r => setTimeout(r, retryAfter * 1000));
    return apiRequest(url, options);
  }

  return response;
}
The critical bug to avoid: retrying 429s without reading Retry-After — that causes the loop I diagnosed for the web frontend. The mobile app must respect Retry-After.

Specific endpoints that need mobile-friendly limits
Endpoint	Current	Mobile-friendly	Reason
POST /api/auth/refresh/	user: 1000/day	500/hour	Called every 25 minutes on active use
GET /api/accounts/me/	user: 1000/day	2000/day	Called on every launch + verification polling
GET /api/notifications/unread-count/	user: 1000/day	500/hour	Polled for the bell badge
GET /api/notifications/	user: 1000/day	500/hour	Polled + paginated
GET /api/posts/	user: 1000/day	5000/day	Feed pagination
GET /api/posts/letters/inbox/	user: 1000/day	500/hour	Badge polling
Implementation: apply the new scopes to specific views:

python
# apps/accounts/views.py — MeView

class MeView(generics.RetrieveUpdateAPIView):
    ...
    def get_throttles(self):
        if self.request.method == 'GET':
            return [UserRateThrottle(scope='auth_me')]
        # PATCH/PUT keep the default
        return super().get_throttles()
Or create dedicated throttle classes:

python
# apps/authentications/throttles.py

from rest_framework.throttling import UserRateThrottle


class AuthRefreshThrottle(UserRateThrottle):
    scope = 'auth_refresh'

class AuthMeThrottle(UserRateThrottle):
    scope = 'auth_me'

class NotificationPollThrottle(UserRateThrottle):
    scope = 'notification_poll'

class ReadThrottle(UserRateThrottle):
    scope = 'read'
Then apply to the relevant views.

What the mobile app must do
Cache aggressively. Don't call /me/ if the cached user is less than 5 minutes old.

Refresh tokens proactively. Track the access token's expiry and refresh at 25 minutes, not at 30.

Batch notification polling. Every 60 seconds, not every 5.

Respect Retry-After. As shown above.

Foreground refresh only when needed. Don't force-refresh on every foreground transition — check if the token is close to expiry first.

Paginated requests should be intentional. If the user is scrolling fast, prefetch; if they're idle, don't.

9. Account management
Status: fully supported.

Feature	Endpoint	Notes
View account	GET /api/accounts/me/	Returns full profile
Update profile	PATCH /api/accounts/me/	display_name, first_name, last_name, bio
Change username	POST /api/accounts/me/username/	Requires uniqueness
Upload avatar	POST /api/accounts/me/avatar/	Multipart, image only
Clear avatar	DELETE /api/accounts/me/avatar/	—
Avatar history	GET /api/accounts/me/avatar/history/	Paginated audit
List sessions	GET /api/accounts/me/sessions/	Login history
Deactivate account	POST /api/accounts/me/deactivate/	30-day grace period
View settings	GET /api/settings/*/	7 categories
Update privacy	PATCH /api/settings/privacy/	is_profile_private, show_in_search, allow_profile_views
Change password	See below	Not a single endpoint — see note
Delete data export	POST /api/settings/data-storage/export/	Requests data export
Schedule deletion	POST /api/settings/data-storage/delete/	30-day hard delete
Cancel deletion	DELETE /api/settings/data-storage/delete/	—
Password change for authenticated users:

Note: your backend doesn't have a dedicated POST /api/accounts/me/password/ endpoint. Password changes go through the reset flow (/password/reset/ → email → /password/reset/confirm/).

For mobile: this is a slightly awkward UX — the user has to check email to change their password. Consider adding a dedicated authenticated password change:

python
# apps/accounts/views.py — new view

class ChangePasswordView(APIView):
    """
    POST /api/accounts/me/password/

    Change password for the currently authenticated user.
    Requires the current password for verification.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        current_password = request.data.get('current_password', '')
        new_password = request.data.get('new_password', '')
        new_password_confirm = request.data.get('new_password_confirm', '')

        if not request.user.check_password(current_password):
            return Response(
                {'current_password': ['Incorrect password.']},
                status=400,
            )
        if new_password != new_password_confirm:
            return Response(
                {'new_password_confirm': ['Passwords do not match.']},
                status=400,
            )
        from apps.authentications.validators import validate_strong_password
        try:
            validate_strong_password(new_password)
        except Exception as e:
            return Response({'new_password': [str(e)]}, status=400)

        request.user.set_password(new_password)
        request.user.save(update_fields=['password'])

        # Invalidate all other sessions
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
        OutstandingToken.objects.filter(user=request.user).delete()

        return Response({'detail': 'Password changed. Please log in again.'})
Add the URL /api/accounts/me/password/. Wire it in urls.py.

This is new work — the current reset flow works but requires email. Add this for a better mobile UX.

10. Testing environment
Status: needs setup (~1 day).

What's needed
Staging backend URL — a separate Render Web Service pointing at a staging database.

Staging frontend URL — a Vercel preview deployment.

Test accounts — pre-verified accounts for testing.

Recommended setup
Backend staging:

Create a second Render Web Service:

Name: tenderr-staging

Region: same as production

Branch: staging (or develop, whichever you use)

Environment: separate PostgreSQL database (Supabase staging project), separate Redis (Upstash staging or Render Key Value staging)

Env vars: mirror production, but:

DJANGO_DEBUG=True (or False — your choice; I'd keep it False to match prod)

DJANGO_ALLOWED_HOSTS=
tenderr-staging.onrender.com

CORS_ALLOWED_ORIGINS=
https://tenderr-staging.vercel.app

FRONTEND_URL=
https://tenderr-staging.vercel.app

MODERATION_AUTO_APPROVE=True (for testing convenience)

Different DJANGO_SECRET_KEY

Different EMAIL_SERVICE_SECRET

Same RESEND_API_KEY (or a separate one)

Same OPENAI_API_KEY (or a separate one)

Test accounts:

Create a seeding script:

python
# backend/scripts/seed_staging.py
"""
Seed staging with test accounts.

Run once on staging after deploy:
    python manage.py shell < scripts/seed_staging.py
"""
from django.contrib.auth import get_user_model
from django.utils import timezone

User = get_user_model()

TEST_ACCOUNTS = [
    ('alice@staging.ornder.com', 'alice_staging', 'Alice Staging', True),
    ('bob@staging.ornder.com', 'bob_staging', 'Bob Staging', True),
    ('carol@staging.ornder.com', 'carol_staging', 'Carol Staging', False),
    ('moderator@staging.ornder.com', 'moderator_staging', 'Mod Staging', True),
]

for email, username, display_name, verified in TEST_ACCOUNTS:
    user, created = User.objects.get_or_create(
        email=email,
        defaults={
            'username': username,
            'display_name': display_name,
            'is_active': True,
            'email_verified_at': timezone.now() if verified else None,
        },
    )
    if created:
        user.set_password('<unique-staging-password>')
        if username == 'moderator_staging':
            user.is_staff = True
        user.save()
        print(f'Created: {email} / <unique-staging-password>')
    else:
        print(f'Exists: {email}')
Note:
carol@staging.ornder.com
 is unverified — useful for testing the verification gate. Alice, Bob, and the moderator are verified.

The mobile team gets:

Staging base URL:
https://tenderr-staging.onrender.com/api/

Test accounts with passwords

A test community and test posts (seed them too, or let the mobile team create them)

Test data seeding
Also seed some content for testing:

python
# In the same script
from apps.posts.models import Post
from apps.communities.models import Community, CommunityPost

alice = User.objects.get(email='alice@staging.ornder.com')
bob = User.objects.get(email='bob@staging.ornder.com')

# Test posts
Post.objects.get_or_create(
    author=alice,
    content='Test post from Alice — public',
    defaults={'status': 'approved', 'is_anonymous': False},
)
Post.objects.get_or_create(
    author=bob,
    content='Test post from Bob — anonymous',
    defaults={'status': 'approved', 'is_anonymous': True},
)

# Test community
comm, _ = Community.objects.get_or_create(
    slug='test-community',
    defaults={'name': 'Test Community', 'description': 'For mobile testing'},
)
comm.admins.add(alice)
What to tell the frontend team — summary
Already supported — use immediately:

✅ Native JWT auth — use Authorization: Bearer <token>. All endpoints work. Token lifetimes: access 30 min, refresh 14 days. Refresh rotates tokens — store the new one.

✅ All API endpoints — same contract as web. Pagination, errors, field names all identical.

✅ Media uploads — Cloudinary handles React Native multipart. Field names: avatar (5 MB), media (50 MB).

✅ Privacy & anonymity — fully backend-enforced. author_info.type === 'anonymous' is authoritative.

✅ Account management — all endpoints work for mobile.

Needs backend work — coordinate with backend team:

🚧 Push notifications — new PushToken model + /api/notifications/push/* endpoints + Expo delivery service. ~1 week.

🚧 Deep links — backend just needs to keep FRONTEND_URL pointing at
https://ornder.com
. The AASA and assetlinks.json files live on the frontend domain, not Django. ~2 days of backend change (mostly confirming nothing needs to change) + frontend AASA/assetlinks setup.

🚧 OAuth client IDs — mobile needs its own client IDs registered in Google Cloud Console and Apple Developer. Backend needs small changes to accept multiple client IDs (~half a day).

⚠️ Rate limiting — mobile-friendly scopes needed (auth_refresh, auth_me, notification_poll, read). Without them, active mobile users hit the 1000/day limit. ~1 day.

🚧 Staging environment — new Render service + Supabase staging DB + seed script. ~1 day.

🚧 Authenticated password change — optional endpoint /api/accounts/me/password/. ~2 hours.

Not needed — already done:

✅ Session restoration — call POST /api/auth/refresh/ on launch with the stored refresh token.

✅ Cross-device verification — GET /api/accounts/me/ returns current is_email_verified. No re-login needed.

✅ Multiple device sessions — each login creates a separate refresh token. Logout one device doesn't affect others.

✅ Session revocation after password change — refresh tokens invalidated. Forces re-login.

✅ Session revocation after deactivation — access tokens 401 immediately.

Total backend work estimate: ~2 weeks (push notifications, deep link confirmation, OAuth multi-client support, rate limit scopes, staging, password change endpoint).

Total frontend mobile work: React Native setup, auth flow, all screens (reusing the existing API contract), push notification handling, deep link handling. This is the bulk of the work.

Recommendation: ship the mobile app without push notifications first. Get auth, navigation, feeds, posts, comments, letters working. Then add push in a second iteration. Deep links and OAuth should be done together with the initial launch — they're needed for a usable mobile app.

Detailed answers to each question
Q: Do we need a separate backend for mobile?
No. The same Django backend serves web and mobile. There is no "mobile API" vs "web API." The only difference is how the client authenticates:

Web: Authorization: Bearer header added by the Next.js proxy from an httpOnly cookie.

Mobile: Authorization: Bearer header from the token stored in the platform keychain.

Both hit the same Django endpoints. The backend doesn't know or care which client is calling it — it only reads the Authorization header.

Q: Do we need session cookies for mobile?
No. Mobile uses JWT only. No cookies. The mobile app's HTTP client should not store cookies. If it does (some HTTP clients do this by default), it doesn't hurt — Django ignores cookies for JWT auth — but it's cleaner to disable cookie storage in the mobile HTTP client.

Q: How does the mobile app handle token expiry?
Access tokens expire after 30 minutes. The mobile app should:

Check the access token's expiry before each API call.

If it expires in < 5 minutes, refresh proactively.

If a request returns 401, refresh and retry.

Refresh = POST /api/auth/refresh/ with the current refresh token → new access + new refresh. Store both.

Q: How does the mobile app handle logout?
Call POST /api/auth/logout/ with the refresh token.

Delete the access and refresh tokens from the keychain.

Delete the push token from the backend (DELETE /api/notifications/push/all/).

Clear the local cache.

All four steps are necessary. The logout endpoint only blacklists the refresh token. The keychain cleanup is the app's responsibility. The push token cleanup prevents the logged-out device from receiving pushes for the previous user.

Q: How does the mobile app handle account deletion?
User taps "Delete account" in settings.

Call POST /api/settings/data-storage/delete/ — schedules deletion 30 days out.

Do not clear local state yet. The user can log back in to cancel.

Show a banner: "Account will be deleted in 30 days. Log back in to cancel."

Optionally, offer DELETE /api/settings/data-storage/delete/ to cancel.

Hard delete happens 30 days later — a backend cron job is needed to process delete_scheduled_at < now(). Check if you have this task:

python
@shared_task
def process_scheduled_deletions():
    from apps.accounts.models import UserDeactivationLog
    from django.utils import timezone
    due = UserDeactivationLog.objects.filter(
        hard_deleted_at__isnull=True,
        scheduled_deletion_at__lte=timezone.now(),
    )
    for log in due:
        log.user.delete()   # cascades to all related data
        log.hard_deleted_at = timezone.now()
        log.save(update_fields=['hard_deleted_at'])
If you don't have this, add it to Celery Beat. Without it, "delete" is never actually executed.

Q: How does the mobile app handle verification?
User registers → response includes email_verification_required: true.

Mobile stores tokens and shows "Verify your email" screen.

The verification email is sent (via Next.js email service — works for mobile too, since email is email).

User clicks the link in the email → opens
https://ornder.com/verify-email?token=.
.. in a browser.

If mobile app is installed: the deep link opens the app → app calls POST /api/auth/email/verify/ with the token → verified.

If mobile app isn't installed: the browser opens the web verification page → web app calls POST /api/auth/email/verify/ → verified.

Either way, email_verified_at is set.

The mobile app polls GET /api/accounts/me/ every 30s while on the verify screen (same as web). When is_email_verified becomes true, proceed to the app.

Alternatively: the mobile app can handle the URL directly. Configure a custom URL scheme (e.g. ornder://verify-email?token=...) and have the backend email use that scheme for mobile-targeted emails. But — the current email templates use
https://ornder.com/verify-email?token=.
.. which works for both, because Universal Links will open the mobile app if installed. No changes needed — the existing email link works for both web and mobile.

Q: What about the frontend's httpOnly cookie approach — doesn't that mean web and mobile behave differently?
Yes — and that's intentional and correct.

Aspect	Web	Mobile
Token storage	httpOnly cookies	Platform keychain
Auth header	Added by Next.js proxy	Added by mobile HTTP client
CORS	Handled by proxy	Not applicable (mobile has no CORS)
CSRF	Cookies require CSRF protection	JWT is not vulnerable to CSRF
Token refresh	Handled by proxy on 401	Handled by mobile on 401
Both use the same JWT tokens, issued by the same endpoints. The difference is where the tokens are stored and how they're attached to requests. Django doesn't care — it reads Authorization: Bearer from both.

Q: What if the mobile app's access token is stolen?
Risk assessment:

Access token stolen (30-min lifetime): the thief can act as the user for 30 minutes. Mitigation: keep the access token in secure keychain (iOS Keychain / Android Keystore). Disable access token in request logs. Do not log the token anywhere.

Refresh token stolen (14-day lifetime): the thief can mint new access tokens for 14 days. Mitigation: store refresh token in secure keychain. Do not put it in AsyncStorage or other unencrypted storage. Enable ROTATE_REFRESH_TOKENS (already on) so if the thief uses the refresh token, the legitimate app's next refresh gets a new token and the thief's token gets blacklisted — the thief's session ends.

The keychain requirement is critical:

iOS: use expo-secure-store (backed by iOS Keychain).

Android: use expo-secure-store (backed by Android EncryptedSharedPreferences).

Do not use AsyncStorage for tokens.

expo-secure-store is the recommended storage.

Q: What about session revocation after password change?
The backend already handles this — PasswordResetConfirmView deletes all OutstandingToken rows for the user. All refresh tokens become invalid. The next refresh from any device will 401.

Mobile must handle this gracefully: when a refresh returns 401, clear the keychain and show the login screen. Don't retry — the token is permanently invalid.

Q: Is there a "logout all devices" option for mobile?
Not currently. Two ways to implement:

New endpoint: POST /api/auth/logout-all/ — deletes all OutstandingToken rows for the user. All devices must re-login. (See the snippet in section 1.)

Password change: changing the password invalidates all sessions. If the user suspects compromise, they can change password.

Add endpoint #1 for the mobile app — it's a small addition and gives users a "log out everywhere" option.

What to add to the backend — quick reference
New files to create
text
apps/notifications/
├── models.py                 → PushToken model
├── services/
│   └── push.py              → Expo push delivery
├── tasks.py                 → send_push_task, cleanup_stale_push_tokens
└── views.py                 → push register/unregister endpoints

apps/accounts/
├── views.py                 → ChangePasswordView (new)
└── urls.py                  → /me/password/ route

apps/authentications/
├── services/google.py       → accept multiple client IDs
├── services/apple.py        → accept multiple client IDs
├── serializers.py           → OAuthSerializer.client_id
└── views.py                 → pass client_id to token verifiers

config/settings/base.py      → mobile-friendly throttle scopes
Files to modify
text
apps/notifications/services/create.py    → call send_push_task on new notifications
apps/notifications/urls.py               → push endpoints
apps/accounts/urls.py                    → /me/password/ route
apps/authentications/views.py            → OAuth client_id passthrough
config/settings/base.py                  → rate limit scopes
CELERY_BEAT_SCHEDULE                     → cleanup tasks
Environment variables to add
text
# Mobile OAuth clients
GOOGLE_CLIENT_ID_IOS=<ios client id>
GOOGLE_CLIENT_ID_ANDROID=<android client id>
APPLE_CLIENT_ID_IOS=com.ornder.app
APPLE_CLIENT_ID_ANDROID=com.ornder.android

# Expo push (server-side — the push API key isn't needed for Expo's push service)
# But if you use FCM/APNs directly:
FCM_SERVER_KEY=<optional>
APNS_KEY_ID=<optional>
APNS_TEAM_ID=<optional>
APNS_PRIVATE_KEY=<optional>
Frontend team needs to provide
iOS bundle ID (e.g.
com.ornder.app
) — for Apple OAuth + Universal Links

Android package name (e.g.
com.ornder.app
) — for Android OAuth + App Links

Android SHA-1 fingerprint — for Android OAuth + App Links

Google OAuth client IDs (iOS + Android) — create in Google Cloud Console, share the client IDs with backend

Expo project ID — for push notifications (mobile team handles this in app.json)

Apple Team ID — for Universal Links AASA file

AASA + assetlinks.json — the frontend team configures these on
ornder.com

TL;DR
The backend is ready for mobile auth, API access, media uploads, privacy, and account management. The only thing missing is push notifications infrastructure.

Critical realization: the mobile app does not use the Next.js proxy. It calls Django directly with Authorization: Bearer. That's already how the backend works — the web proxy was just a cookie-conversion layer. No new auth endpoints needed.

Work needed before mobile launch:

Priority	Task	Effort
P0	Rate limit scopes (auth_refresh, auth_me, notification_poll, read)	1 day
P0	Confirm FRONTEND_URL=
https://ornder.com
 (deep link fallback)	0
P1	Multi-client OAuth (Google iOS/Android + Apple iOS/Android)	2 days
P1	Staging environment + test accounts	1 day
P2	Push notifications (new)	1 week
P2	POST /api/accounts/me/password/	2 hours
P2	POST /api/auth/logout-all/	2 hours
The mobile app can ship without push — the in-app notification bell works via polling /api/notifications/unread-count/. Add push in a second release.

The mobile app can ship without deep links — emails will open in the browser. Add deep links when the mobile team sets up the AASA/assetlinks files.

What the frontend team should start on right now:

Set up Expo project.

Build auth flow (register, login, refresh, logout).

Build the main screens using the existing API contract.

Set up keychain storage for tokens.

Test against the staging environment (backend team sets up in parallel).

Coordinate with backend team on:

Staging URLs + test accounts (send by end of week).

OAuth client IDs (frontend creates them, backend configures to accept them).

Push notification payload format (backend team will send the JSON schema).

Deep link URL paths (already agreed — same as web paths).

The backend can support all mobile requirements within 2-3 weeks of focused work. The mobile app is largely a fresh client on top of a stable, well-documented API. No architectural changes are needed — just adding the missing pieces (push, staging, mobile throttles).
