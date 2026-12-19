# Architecture

## High-level diagram
┌────────────────────────────────────────────────────────────────┐
│ CLIENT LAYER │
│ │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│ │ Web browser │ │ iOS app │ │ Android app │ │
│ └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ │
│ │ │ │ │
│ │ HTTPS │ HTTPS │ HTTPS │
│ ▼ ▼ ▼ │
│ ┌──────────────────────────────────────────────────┐ │
│ │ Next.js frontend (ornder.com) │ │
│ │ - Server-side rendering │ │
│ │ - httpOnly cookie proxy for web │ │
│ │ - React Email template rendering │ │
│ │ - /api/emails/send endpoint (Django calls it) │ │
│ └──────────────────┬───────────────────────────────┘ │
│ │ │
└─────────────────────┼──────────────────────────────────────────┘
│ HTTPS (JWT Bearer for mobile, or proxy for web)
▼
┌────────────────────────────────────────────────────────────────┐
│ BACKEND (Django) │
│ │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Django REST Framework API (tenderr.onrender.com) │ │
│ │ - 7 domain apps │ │
│ │ - JWT auth, OAuth, email verification │ │
│ │ - 100+ endpoints │ │
│ └─────────┬──────────┬──────────┬──────────┬──────────┘ │
│ │ │ │ │ │
│ ▼ ▼ ▼ ▼ │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ │
│ │PostgreSQL│ │ Redis │ │Celery + │ │ Cloudinary│ │
│ │(Supabase)│ │(Upstash) │ │Beat │ │ (media) │ │
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘ │
│ │
│ External services: │
│ - OpenAI (moderation) │
│ - Google/Apple (OAuth token verification) │
│ - Next.js /api/emails/send (email delivery via Resend) │
│ │
└────────────────────────────────────────────────────────────────┘

text

## The seven domain apps

| App | Purpose | Main models |
| :--- | :--- | :--- |
| **accounts** | User identity, profiles, relationships | `User`, `StandWith`, `Companion`, `Block`, `AvatarUpload`, `UserSession`, `UserDeactivationLog` |
| **authentications** | JWT, OAuth, email verification, password reset | `OAuthAccount`, `EmailVerificationToken`, `PasswordResetToken`, `LoginAttempt` |
| **posts** | Main feed, comments, reactions, letters | `Post`, `Comment`, `Reaction`, `AnonymousLetter`, `SavedPost` |
| **communities** | Communities, articles, discussions, roles | `Community`, `CommunityMembership`, `CommunityPost`, `CommunityPostComment`, `Discussion`, `DiscussionMessage`, `CommunityWarning` |
| **moderation** | AI + human moderation | `ModerationFlag`, `Report` |
| **notifications** | In-app + email + push notifications | `Notification`, `NotificationPreference`, `PushToken` |
| **settings** | User preferences | `UserSettings` |

## Request flow (web)
Browser → Next.js (ornder.com) → /api/proxy/* → tenderr.onrender.com
│
▼
Read httpOnly cookie 'unheard_access'
│
▼
Forward to Django with Authorization: Bearer <access>
│
▼
Django processes request
│
▼
Response returns to Next.js → browser

text

## Request flow (mobile)
iOS/Android app → tenderr.onrender.com directly
│
▼
Reads JWT from platform keychain
│
▼
Sends Authorization: Bearer <access>
│
▼
Django processes request
│
▼
Response returns to mobile app

text

**The mobile app does NOT go through the Next.js proxy.** It talks directly to Django using JWT Bearer tokens. Same Django endpoints, same responses.

## Key design principles

### 1. Anonymity is a backend guarantee

The frontend renders "Anonymous" based on a type flag, but the **backend never exposes the real author** for anonymous content. Every serializer checks `is_anonymous` and returns a masked `author_info`. **If the mobile app ignores the frontend hint, it still can't see the identity.**

### 2. Compliance is enforced server-side

- Moderation is enforced by the backend permission layer
- Privacy settings are enforced by the backend
- Email verification is enforced by the backend
- Block relationships are enforced by the backend
- Community role permissions are enforced by the backend

**The frontend cannot bypass any of these.** It can only provide a good UX.

### 3. Async everything

- Moderation scans run in Celery tasks
- Email delivery goes through a Next.js endpoint (async)
- Push delivery runs in Celery tasks
- Discussion auto-close runs in Celery Beat
- Warning expiry runs in Celery Beat
- Notification cleanup runs in Celery Beat

**No slow operation blocks an HTTP response.**

### 4. Prefer fail-open for user experience

Where the choice exists, prefer fail-open:
- Moderation: if OpenAI is down, approve the content (the crisis keyword scan runs first)
- Email: if the email service is down, the registration still succeeds
- Push: if Expo is down, the in-app notification still exists

**The user's core action (posting, commenting, etc.) always succeeds.** Side effects (email, push, moderation scans) recover on retry.

### 5. Transactions for consistency

Notifications are created in the **same transaction** as the interaction they belong to. If the interaction rolls back, the notification rolls back too. Prevents ghost notifications.

## Environment separation

| Environment | Settings module | Database | Media | Email backend |
| :--- | :--- | :--- | :--- | :--- |
| **Local dev** | `development.py` | Local Postgres | Local filesystem | Console |
| **Production** | `production.py` | Supabase Postgres | Cloudinary | Resend via Next.js |
| **Staging** (planned) | `production.py` with staging env | Supabase staging | Cloudinary | Resend via Next.js staging |

All three use the same code. Only env vars differ.

## Data flow — a post creation example
Mobile app: POST /api/posts/create/ with Bearer token

Django:
a. JWTAuthentication validates token → request.user = User instance
b. IsEmailVerified reads User.email_verified_at from DB
c. PostCreateSerializer validates payload
d. Post.objects.create(..., status='pending' or 'approved')
e. post_save signal → enqueue_moderation() if MODERATION_AUTO_APPROVE is False
f. Response: { post data }

Celery worker (async):
a. moderate_content(content_type='post', object_id=post.id)
b. Crisis keyword scan → if hit, flag critical
c. OpenAI moderation → if high toxicity/threat, flag
d. Otherwise approve

If flagged, moderation admin reviews in Django admin

If approved by either path, post appears in feed

text

## Why a Next.js proxy?

For the **web** app, the proxy exists because:
- `localStorage` is XSS-vulnerable → tokens should be httpOnly cookies
- Cross-origin cookies have painful CORS + SameSite requirements
- Same-origin proxy avoids all of that

For **mobile**, none of these constraints apply:
- Tokens live in the OS keychain (not accessible to other apps)
- No CORS for native apps
- No SameSite constraints

So mobile talks directly to Django.
