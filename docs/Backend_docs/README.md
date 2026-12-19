# Ornder Backend Documentation

Ornder (formerly "tenderr") is a trauma-informed anonymous social platform.
This is the complete technical documentation for the Django backend.

## What is Ornder?

A platform where vulnerable people can:
- Post anonymously (default) or publicly
- Find solidarity ("Me Too" / "Love" reactions)
- Receive anonymous letters (one-way private notes)
- Join curated communities focused on victim support and mental health
- Participate in timed discussions moderated by community admins
- Connect via "Stand With" (private bookmark) and "Companion" (mutual connection)

## Quick facts

| | |
| :--- | :--- |
| Backend framework | Django 5 + DRF |
| Database | PostgreSQL (Supabase) |
| Cache / Queue | Redis (Upstash / Render Key Value) |
| Async tasks | Celery + Celery Beat |
| Media storage | Cloudinary |
| Email | Resend (via Next.js React Email templates) |
| Auth | JWT (SimpleJWT) + OAuth (Google, Apple) |
| Moderation | OpenAI omni-moderation-latest + crisis keyword scan |
| Frontend | Next.js (same mono repo as the backend, located in the root directory) |
| Hosting | Render (backend), Vercel (frontend) |

## Documentation index

| # | Document | What it covers |
| :--- | :--- | :--- |
| 01 | [Architecture](01-architecture.md) | How the pieces fit together |
| 02 | [Data Models](02-data-models.md) | Every model, field, relationship |
| 03 | [Authentication](03-authentication.md) | JWT, OAuth, cookies, email verification |
| 04 | [API Reference](04-api-reference.md) | Every endpoint with request/response |
| 05 | [Privacy & Anonymity](05-privacy-and-anonymity.md) | The privacy contract and how it's enforced |
| 06 | [Notifications](06-notifications.md) | In-app, email, push |
| 07 | [Communities](07-communities.md) | Communities, articles, discussions, roles |
| 08 | [Moderation](08-moderation-pipeline.md) | AI + human moderation pipeline |
| 09 | [Email System](09-email-system.md) | Resend + Next.js React Email |
| 10 | [Mobile Readiness](10-mobile-readiness.md) | What the mobile app needs |
| 11 | [Deployment](11-deployment.md) | Render, Supabase, Cloudinary, Vercel |
| 12 | [Environment Variables](12-environment-variables.md) | Every env var |
| 13 | [Testing](13-testing.md) | Test structure and running tests |
| 14 | [Migrations](14-migrations.md) | Migration history and procedures |
| 15 | [Troubleshooting](15-troubleshooting.md) | Common errors and fixes |
| 16 | [Glossary](16-glossary.md) | Domain terms |


## App structure
backend/
├── config/ Django project settings
│ ├── settings/
│ │ ├── base.py Shared settings
│ │ ├── development.py Local dev overrides
│ │ └── production.py Production overrides
│ ├── urls.py URL routing
│ ├── wsgi.py WSGI entry (production)
│ └── asgi.py ASGI entry (Channels)
├── apps/ Domain apps
│ ├── accounts/ User, profiles, relationships
│ ├── authentications/ JWT, OAuth, email verification
│ ├── posts/ Feed, comments, reactions, letters
│ ├── communities/ Communities, articles, discussions
│ ├── moderation/ AI + report moderation pipeline
│ ├── notifications/ In-app, email, push notifications
│ └── settings/ User preferences (7 categories)
├── templates/ Email templates (deprecated — moved to Next.js)
├── docs/ This documentation
└── manage.py

text

## Contributing

Before making any change:
1. Read the relevant doc for the app you're touching
2. Check the "Privacy & Anonymity" doc — most bugs in this app are privacy bugs
3. Run the full test suite: `pytest`
4. Verify migrations are clean: `python manage.py makemigrations --check --dry-run`

What the frontend must do (web)
The Next.js proxy handles:

Reading httpOnly cookie → attaching Bearer header

On 401 → calling /api/auth/refresh/ → updating cookie → retrying

On 403 with x-ornder-verification-required: true → redirecting to /verify-email

On 401 with x-auth-session-expired: true → clearing state → redirecting to /login

What the mobile app must do
Store tokens in keychain (iOS Keychain / Android Keystore via expo-secure-store)

Attach Bearer header to every authenticated request

On 401 — call /api/auth/refresh/, update keychain, retry the original request

On 403 with verification message — show verify-email screen

On app launch — restore session via refresh token (if any)

On logout — call /api/auth/logout/, then clear keychain

Proactive refresh at 25 minutes (recommended)

Handle 429 — read Retry-After, wait, retry
