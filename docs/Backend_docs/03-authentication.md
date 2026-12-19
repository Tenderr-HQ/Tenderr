# Authentication

Ornder uses JWT tokens issued by Django. Two clients consume them:
- **Web** — through the Next.js proxy (httpOnly cookies)
- **Mobile** — directly (platform keychain)

Both use the same JWT tokens from the same endpoints.

## Token model

| Token | Lifetime | Storage (web) | Storage (mobile) |
| :--- | :--- | :--- | :--- |
| `access` | 30 minutes | httpOnly cookie | Keychain |
| `refresh` | 14 days | httpOnly cookie | Keychain |

**Algorithm:** HS256. **Signing key:** `SECRET_KEY` from settings.

**JWT payload includes:**
```json
{
  "user_id": "<uuid>",
  "token_type": "access",
  "exp": 1234567890,
  "iat": 1234567800,
  "jti": "<unique-token-id>",
  "is_email_verified": true
}

is_email_verified in the payload is for the frontend's UI gating only. The backend always reads User.email_verified_at from the DB — never the JWT claim. This is how cross-device verification works.

Endpoints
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
Response 201:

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
  "access": "eyJ...",
  "refresh": "eyJ...",
  "email_verification_required": true
}
Side effects: verification email + welcome email sent (async via Next.js). Verification token created (24h TTL).

Throttle: register — 10/hour.

Login
http
POST /api/auth/login/
Content-Type: application/json

{"email": "ada@example.com", "password": "Str0ng!Passw0rd"}
Response 200:

json
{
  "user": { /* full user */ },
  "access": "eyJ...",
  "refresh": "eyJ..."
}
Throttle: login — 20/hour.

OAuth
http
POST /api/auth/oauth/
Content-Type: application/json

{
  "provider": "google",
  "id_token": "eyJ...google-id-token...",
  "client_id": "000-xxx.apps.googleusercontent.com"  // optional
}

Providers: google, apple.

Flow:

Client completes the provider's OAuth flow (browser or native SDK)

Provider returns an id_token

Client POSTs the id_token to this endpoint

Backend verifies the token signature against the provider's public keys

Three user-resolution cases:

OAuth account exists → log in the linked user

Email matches an existing user → link OAuth account to that user

New email → create a new user

email_verified_at is set (provider already verified the email)

Returns user + access + refresh

Multi-client support: client_id is optional. If provided, the token is validated against that client ID. If omitted, the default GOOGLE_CLIENT_ID / APPLE_CLIENT_ID from settings is used.

For mobile, the app should pass its own client ID.

Throttle: oauth — 60/hour.

Refresh
http
POST /api/auth/refresh/
Content-Type: application/json

{"refresh": "eyJ...refresh-token..."}
Response 200:

json
{
  "access": "eyJ...new-access...",
  "refresh": "eyJ...new-refresh...",
  "user": { /* user */ }
}
Token rotation: ROTATE_REFRESH_TOKENS = True. Every refresh returns a new refresh token and blacklists the old one. The client must store the new refresh token.

Cookie behavior (web): the web app's proxy also reads unheard_refresh from cookies. See the frontend proxy docs.

Errors: 401 on invalid/expired/blacklisted refresh token.

Logout
http
POST /api/auth/logout/
Authorization: Bearer <access>
Content-Type: application/json

{"refresh": "eyJ..."}
Response 200: {"detail": "Logged out."}

Behavior: blacklists the provided refresh token. Access token remains valid until 30-min expiry (JWT is stateless) but can't be refreshed.

Mobile must call this on user-initiated logout to revoke the refresh token.

Email verification
Verify:

http
POST /api/auth/email/verify/
Content-Type: application/json

{"token": "<token-from-email>"}
Response 200: {"detail": "Email verified."}
Errors: 400 if token is invalid or expired.

Resend:

http
POST /api/auth/email/resend/
Authorization: Bearer <access>
Response 204: (or 200 {"detail": "Already verified."} if already verified)

Throttle: password_reset — 5/hour (reused).

Enforcement: every protected endpoint checks User.email_verified_at IS NOT NULL via IsEmailVerified. Unverified users get 403 with:

json
{"detail": "Please verify your email address before continuing. Check your inbox for the verification link."}
Password reset
Request:

http
POST /api/auth/password/reset/
Content-Type: application/json

{"email": "ada@example.com"}
Response 200: {"detail": "If that email exists, a reset link has been sent."} (always 200 — prevents enumeration)

Confirm:

http
POST /api/auth/password/reset/confirm/
Content-Type: application/json

{
  "token": "<token-from-email>",
  "new_password": "NewStr0ng!Password",
  "new_password_confirm": "NewStr0ng!Password"
}
Response 200: {"detail": "Password updated. Please log in again."}

Side effect: all outstanding refresh tokens are invalidated (OutstandingToken.objects.filter(user=user).delete()). The user must log in again on all devices.

Token verification
http
POST /api/auth/token/verify/
Content-Type: application/json

{"token": "eyJ..."}
Response 200 if valid, 401 if invalid. Used by SSR bootstrapping.

The email verification gate
The permission class
IsEmailVerified in apps/authentications/permissions.py:

python
class IsEmailVerified(BasePermission):
    message = 'Please verify your email address before continuing. Check your inbox for the verification link.'

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not getattr(user, 'is_authenticated', False):
            return True  # let IsAuthenticatedOrReadOnly handle it
        if getattr(user, 'is_staff', False):
            return True  # staff bypass
        # Always read from DB — never trust JWT claim
        from django.contrib.auth import get_user_model
        User = get_user_model()
        return User.objects.filter(
            pk=user.pk,
            email_verified_at__isnull=False,
        ).exists()
Key behaviors:

Reads from DB on every request (cross-device verification works immediately)

Returns True for anonymous users (so IsAuthenticatedOrReadOnly can deny them separately)

Staff bypass

Fails closed on any ambiguity

The global default
In config/settings/base.py:

python
REST_FRAMEWORK['DEFAULT_PERMISSION_CLASSES'] = [
    'rest_framework.permissions.IsAuthenticatedOrReadOnly',
    'apps.authentications.permissions.IsEmailVerified',
]
Every view that doesn't declare its own permission_classes gets both.

Open endpoints (no IsEmailVerified)
These endpoints MUST remain accessible to unverified users:

Endpoint	Permission	Reason
POST /api/auth/register/	AllowAny	Can't have verification before account exists
POST /api/auth/login/	AllowAny	Login itself must work
POST /api/auth/oauth/	AllowAny	OAuth users skip verification
POST /api/auth/refresh/	AllowAny	Token refresh must work
POST /api/auth/logout/	IsAuthenticated	Logout always works
POST /api/auth/email/verify/	AllowAny	This IS the verification
POST /api/auth/email/resend/	IsAuthenticated	Resend verification
POST /api/auth/password/reset/	AllowAny	Recovery must work
POST /api/auth/password/reset/confirm/	AllowAny	Confirm recovery
POST /api/auth/token/verify/	AllowAny	Token validity check
GET /api/accounts/me/	IsAuthenticated	Status check — the frontend needs this to know is_email_verified
Everything else requires IsEmailVerified.

Public read endpoints
Some read endpoints use AllowAny (not because they're exempt from verification, but because they're genuinely public):

Endpoint	Why public
GET /api/posts/	Public feed
GET /api/posts/<id>/	Public post detail
GET /api/posts/<id>/comments/	Public comments
GET /api/posts/explore/*	Public explore
GET /api/communities/	Public community list
GET /api/communities/<slug>/	Public community detail
GET /api/communities/<slug>/posts/	Public community posts
GET /api/communities/<slug>/discussions/	Public discussions
GET /api/accounts/profile/<username>/	Public profile
GET /api/accounts/profile/<username>/posts/	Public profile posts
GET /api/accounts/search/	Public search
These are accessible to anyone — anonymous, unverified, or verified. The IsAuthenticatedOrReadOnly + IsEmailVerified default combination handles this: anonymous GET passes both (unverified check returns True for anonymous), authenticated unverified GET is denied (they're authenticated but unverified).

Wait — that's a problem: authenticated but unverified users should be able to READ public feeds. IsEmailVerified returning False for authenticated users blocks them from reading too.

The fix: the read endpoints explicitly declare permission_classes = [AllowAny]. Then the default permission classes don't apply, and both anonymous and unverified users can read.

Verified read endpoint behavior:

Anonymous → ✅ allowed (AllowAny)

Authenticated unverified → ✅ allowed (AllowAny)

Authenticated verified → ✅ allowed (AllowAny)

Verified write endpoint behavior:

Anonymous → ❌ 401 (IsAuthenticatedOrReadOnly + IsEmailVerified — the anonymous branch returns True, but IsAuthenticatedOrReadOnly returns False for writes)

Authenticated unverified → ❌ 403 (IsAuthenticatedOrReadOnly passes, IsEmailVerified fails)

Authenticated verified → ✅ 200/201

Session lifecycle
Web (via Next.js proxy)
Login → POST /api/auth/login/ → tokens → proxy sets httpOnly cookies

Any request → proxy reads cookie → attaches Bearer → Django

Access expires (30 min) → next request 401 → proxy refreshes → retries

Refresh expires (14 days) → proxy can't refresh → browser cleared → redirect to /login

Mobile (direct)
Login → POST /api/auth/login/ → tokens → store in keychain

Any request → read access from keychain → attach Bearer → Django

Access expires (30 min) → next request 401 → client calls /api/auth/refresh/ → update keychain → retry

Refresh expires (14 days) → refresh 401 → clear keychain → login screen

App launch → read refresh from keychain → call /api/auth/refresh/ → restore session

Proactive refresh (recommended for mobile): before the access token expires (e.g. at 25 min), call refresh proactively. This avoids the 401 round-trip.

Cross-device verification
The frontend polls GET /api/accounts/me/ while on /verify-email. When is_email_verified becomes true (from any device), the frontend redirects to /feed.

Why it works: IsEmailVerified reads email_verified_at from the DB on every request. The JWT claim is_email_verified might be stale, but the backend permission check is always fresh.

The frontend still needs to re-fetch /me/ — the cached user in React Query won't automatically update. That's why the verify-email page polls every 30 seconds with refetchQueries.

Security notes
Access token theft
Access token = 30 minutes of access

Mitigation: store in keychain (mobile) or httpOnly cookie (web)

If stolen, the thief has 30 minutes of access as the user

Refresh token theft
Refresh token = 14 days of refresh capability

Mitigation: store in keychain (mobile) or httpOnly cookie (web)

If stolen, the thief can mint new access tokens for 14 days

Rotation limits damage: if the legitimate user refreshes within 14 days, the thief's token is blacklisted and the thief's session ends

Token blacklist
rest_framework_simplejwt.token_blacklist is in INSTALLED_APPS. Every refresh token is tracked. Revoked tokens (logout, password change, rotation) are rejected with 401.

Account deactivation
Setting User.is_active = False immediately invalidates all JWTs (JWTAuthentication rejects tokens for inactive users). Refresh tokens also fail. The user cannot log in.

What the frontend must do (web)
The Next.js proxy handles:

Reading httpOnly cookie → attaching Bearer header

On 401 → calling /api/auth/refresh/ → updating cookie → retrying

On 403 with x-ornder-verification-required: true → redirecting to /verify-email

On 401 with x-auth-session-expired: true → clearing state → redirecting to /login