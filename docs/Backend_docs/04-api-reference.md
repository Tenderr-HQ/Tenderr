
---

## `docs/04-api-reference.md`

```markdown
# API Reference

Base URL (production): `https://tenderr.onrender.com/api/`
Base URL (local): `http://localhost:8000/api/`

## Authentication

All authenticated endpoints require:
```http
Authorization: Bearer <access_token>

Anonymous endpoints (marked "Public") need no auth header.

Response conventions
Paginated responses
json
{
  "count": 47,
  "next": "https://tenderr.onrender.com/api/posts/?page=2",
  "previous": null,
  "results": [ /* items */ ]
}
Error responses
400 — Validation errors (field-level):

json
{
  "email": ["This field is required."],
  "password": ["Password too short."]
}
400 — Business rule error:

json
{"detail": "You cannot send a letter to yourself."}
401 — Authentication required:

json
{"detail": "Authentication credentials were not provided."}
403 — Permission denied:

json
{"detail": "Please verify your email address before continuing."}
404 — Not found:

json
{"detail": "Not found."}
429 — Rate limited:

json
{"detail": "Request was throttled. Expected available in 3420 seconds."}
Header: Retry-After: 3420

Auth endpoints
POST /api/auth/register/ (Public)
Body: { full_name, username, email, password, password_confirm }

Response 201: { user, access, refresh, email_verification_required }

Errors: 400 (validation), 429 (throttle: 10/hour)

POST /api/auth/login/ (Public)
Body: { email, password }

Response 200: { user, access, refresh }

Errors: 400 (invalid credentials), 429 (throttle: 20/hour)

POST /api/auth/oauth/ (Public)
Body: { provider, id_token, client_id? }

Response 200: { user, access, refresh }

Errors: 400 (invalid token/provider), 429 (throttle: 60/hour)

POST /api/auth/refresh/ (Public)
Body: { refresh }

Response 200: { access, refresh, user }

Errors: 401 (invalid/expired/blacklisted)

POST /api/auth/logout/ (Auth)
Body: { refresh }

Response 200: { detail: "Logged out." }

POST /api/auth/email/verify/ (Public)
Body: { token }

Response 200: { detail: "Email verified." }

Errors: 400 (invalid/expired token)

POST /api/auth/email/resend/ (Auth, unverified OK)
Response 204: empty (or 200 if already verified)

Errors: 429 (throttle: 5/hour)

POST /api/auth/password/reset/ (Public)
Body: { email }

Response 200: { detail: "If that email exists, a reset link has been sent." }

Errors: 429 (throttle: 5/hour)

POST /api/auth/password/reset/confirm/ (Public)
Body: { token, new_password, new_password_confirm }

Response 200: { detail: "Password updated. Please log in again." }

Errors: 400 (invalid token, weak password, mismatch)

POST /api/auth/token/verify/ (Public)
Body: { token }

Response 200: {} if valid

Errors: 401 if invalid

Accounts endpoints
GET /api/accounts/me/ (Auth, unverified OK)
Response 200: Full user profile including:

json
{
  "id": "uuid",
  "email": "ada@example.com",
  "username": "ada_lovelace",
  "display_name": "Ada Lovelace",
  "full_name": "Ada Lovelace",
  "first_name": "Ada",
  "last_name": "Lovelace",
  "avatar_url": "https://res.cloudinary.com/.../avatar.jpg",
  "bio": "...",
  "is_profile_private": false,
  "is_verified_admin": false,
  "is_staff": false,
  "accepts_companion_requests": true,
  "is_email_verified": true,
  "pending_companion_requests_count": 2,
  "date_joined": "2026-01-15T...",
  "last_active": "2026-12-15T...",
  "last_login": "2026-12-15T..."
}
PATCH /api/accounts/me/ (Auth + Verified)
Body: { display_name?, first_name?, last_name?, bio? }

Response 200: updated user

POST /api/accounts/me/username/ (Auth + Verified)
Body: { username }

Response 200: updated user

Errors: 400 (taken, invalid format)

POST /api/accounts/me/avatar/ (Auth + Verified, multipart)
Body: multipart with avatar file

Response 201: { id, url, size_bytes, width, height, is_current, created_at }

Errors: 400 (invalid image, too large)

DELETE /api/accounts/me/avatar/ (Auth + Verified)
Response 204

GET /api/accounts/me/avatar/history/ (Auth)
Response 200: paginated avatar upload history

GET /api/accounts/me/sessions/ (Auth)
Response 200: paginated login history (IP, user agent, timestamps)

POST /api/accounts/me/deactivate/ (Auth + Verified)
Body: { reason? }

Response 200: { detail, scheduled_deletion_at }

GET /api/accounts/search/?q=<query> (Public)
Response 200: paginated public users

Notes: requires q.length >= 2. Respects privacy.

GET /api/accounts/profile/<username>/ (Public)
Response 200: Public profile with:

json
{
  "id": "uuid",
  "username": "ada_lovelace",
  "display_name": "Ada Lovelace",
  "avatar_url": "...",
  "bio": "...",
  "is_verified_admin": false,
  "is_private": false,
  "standing_with": false,
  "companion_status": null | { "id": 42, "status": "pending", "initiated_by_me": true },
  "blocked_by_me": false,
  "has_blocked_me": false
}
Private profiles: returns { id, username, display_name, avatar_url, is_private: true } — no bio, no relationship flags.

GET /api/accounts/profile/<username>/posts/ (Public)
Response 200: paginated approved public posts (is_anonymous=False only)

POST /api/accounts/<username>/stand-with/ (Auth + Verified)
Response 200: { standing_with: bool }

GET /api/accounts/me/stand-with/ (Auth)
Response 200: paginated list of { id, target, created_at }

POST /api/accounts/<username>/companion/ (Auth + Verified)
Response 201: CompanionDto

Errors: 400 (self), 403 (blocked or disabled), 404 (not found), 409 (already exists)

POST /api/accounts/companions/<id>/<action>/ (Auth)
Body: {}
Action: accept or decline

Response 200: CompanionDto

Errors: 400 (already resolved), 404 (not found or wrong recipient)

POST /api/accounts/companions/<id>/cancel/ (Auth)
Response 204

GET /api/accounts/me/companions/ (Auth)
Response 200: paginated accepted companions

GET /api/accounts/me/companions/pending/ (Auth)
Response 200: paginated incoming pending requests

POST /api/accounts/<username>/block/ (Auth + Verified)
Response 200: { blocked: bool }

GET /api/accounts/blocks/ (Auth)
Response 200: paginated blocked users

Posts endpoints
GET /api/posts/ (Public)
Query params:

tab: for_you | most_discussed | latest | recommended (default: for_you)

category: love | life | mental_health | family

intent: vent | advice | similar | talk

Response 200: paginated PostDto. Each post:

json
{
  "id": "uuid",
  "content": "...",
  "category": "mental_health",
  "intent": "vent",
  "allow_comments": true,
  "is_anonymous": true,
  "author_info": {
    "type": "anonymous",
    "display": "Anonymous",
    "clickable": false,
    "username": null,
    "avatar_url": null
  },
  "reactions": { "love": 42, "me_too": 17, "mine": ["love"] },
  "comments_count": 8,
  "letters_count": 0,
  "is_mine": false,
  "is_saved": false,
  "created_at": "2026-12-15T..."
}
GET /api/posts/mine/ (Auth)
Response 200: paginated posts by current user (all statuses)

GET /api/posts/explore/search/?q=<query> (Public)
Response 200:

json
{
  "query": "abuse",
  "users": { "count": 3, "results": [ /* PublicUserDto */ ] },
  "posts": { "count": 5, "results": [ /* PostDto */ ] },
  "communities": { "count": 2, "results": [ /* CommunityDto */ ] }
}
GET /api/posts/explore/top-topics/ (Public)
Response 200: top 5 categories by post count

GET /api/posts/explore/topics/ (Public)
Response 200: all categories with 5 random recent posts each

GET /api/posts/explore/communities/ (Public)
Response 200: up to 5 suggested communities

GET /api/posts/explore/users/ (Public)
Response 200: up to 5 suggested users to companion

POST /api/posts/create/ (Auth + Verified)
Body:

json
{
  "content": "...",
  "category": "mental_health",
  "intent": "vent",
  "allow_comments": true,
  "is_anonymous": true
}
Response 201: PostDto

GET /api/posts/<id>/ (Public)
Response 200: PostDto (404 if pending/removed and you're not the author)

DELETE /api/posts/<id>/ (Auth, author only)
Response 204 (soft delete)

POST /api/posts/<id>/react/ (Auth + Verified)
Body: { type: "love" | "me_too" }

Response 200: { toggled: bool, type }

POST /api/posts/<id>/save/ (Auth + Verified)
Response 200: { saved: bool }

GET /api/posts/saved/ (Auth + Verified)
Response 200: paginated saved posts

GET /api/posts/<id>/comments/ (Public)
Response 200: paginated top-level comments

POST /api/posts/<id>/comments/create/ (Auth + Verified)
Body: { content, parent?, is_anonymous }

Response 201: CommentDto

Errors: 400 (parent is a reply), 403 (comments disabled or blocked)

GET /api/posts/comments/<id>/replies/ (Public)
Response 200: paginated replies to a top-level comment

POST /api/posts/<id>/letters/ (Auth + Verified)
Body: { content, is_sender_anonymous }

Response 201: LetterDto

Errors: 400 (own post), 403 (blocked), 409 (already sent)

GET /api/posts/letters/inbox/ (Auth)
Response 200: paginated received letters

POST /api/posts/letters/<id>/read/ (Auth, recipient only)
Response 200: { is_read: true }

Communities endpoints
GET /api/communities/ (Public)
Response 200: paginated communities with member/post counts + is_member flag

GET /api/communities/hub/ (Public)
Response 200:

json
{
  "random_posts": [ /* 5 random approved posts/articles */ ],
  "suggested_communities": [ /* 5 communities to join */ ],
  "trending_articles": [ /* 5 top-engagement articles */ ]
}
GET /api/communities/me/ (Auth + Verified)
Response 200: paginated memberships for current user

GET /api/communities/<slug>/ (Public)
Response 200: CommunityDetailDto with admins, moderators, viewer_role

POST /api/communities/<slug>/join/ (Auth + Verified)
Response 201: { joined: true }

POST /api/communities/<slug>/leave/ (Auth + Verified)
Response 200: { left: bool }

GET /api/communities/<slug>/posts/ (Public)
Query params: kind — post | article

Response 200: paginated posts (approved only for non-moderators)

POST /api/communities/<slug>/posts/create/ (Auth + Verified)
Body: multipart or JSON

json
{
  "kind": "post" | "article",
  "title": "Required for articles, forbidden for posts",
  "content": "...",
  "is_anonymous": true,
  "media": "<file>"  // multipart only
}
Response 201: CommunityPostDto

Behavior:

Members: post created with status='pending' (needs moderator approval)

Admins/moderators: post created with status='approved'

Media attached → is_anonymous forced to False

GET /api/communities/posts/<id>/ (Public)
Response 200: CommunityPostDto

Visibility: pending/rejected/archived posts visible only to author and moderators

DELETE /api/communities/<slug>/posts/<id>/delete/ (Auth, author or admin)
Response 204 (soft archive)

POST /api/communities/<slug>/posts/<id>/pin/ (Admin)
Response 200: CommunityPostDto with is_pinned toggled

POST /api/communities/posts/<id>/approve/ (Moderator)
Response 200: CommunityPostDto with status='approved'

Side effect: notifies the author (only on pending→approved transition)

POST /api/communities/posts/<id>/reject/ (Moderator)
Body: { reason }

Response 200: CommunityPostDto with status='rejected'

Side effect: notifies the author with the reason

GET /api/communities/posts/<id>/comments/ (Public)
Response 200: paginated top-level comments

POST /api/communities/posts/<id>/comments/create/ (Auth + Verified)
Body: { content, parent?, is_anonymous }

Response 201: CommunityPostCommentDto

POST /api/communities/posts/comments/<id>/remove/ (Author or moderator)
Body: { reason? }

Response 204 (soft remove)

GET /api/communities/<slug>/discussions/ (Public)
Query params: status=open|closed

Response 200: paginated discussions

POST /api/communities/<slug>/discussions/create/ (Admin)
Body: { title, description, is_sensitive, close_at }

Response 201: DiscussionDto

GET /api/communities/discussions/<id>/ (Public)
Response 200: DiscussionDto with is_active, seconds_remaining

POST /api/communities/discussions/<id>/close/ (Admin)
Response 200: DiscussionDto (closed)

GET /api/communities/discussions/<id>/messages/ (Public)
Response 200: paginated messages chronological

POST /api/communities/discussions/<id>/messages/create/ (Member + Verified)
Body: { content, is_anonymous }

Response 201: DiscussionMessageDto

Errors: 403 (discussion closed or not a member)

POST /api/communities/discussions/messages/<id>/delete/ (Moderator)
Body: { reason? }

Response 204

POST /api/communities/<slug>/members/<user_id>/warn/ (Moderator)
Body: { reason }

Response 200: { detail, warning_count, is_suspended }

Auto-suspension: 3 warnings in 7 days → 3-month suspension

POST /api/communities/<slug>/members/<user_id>/suspend/ (Admin)
Body: { days, reason }

Response 200: { detail, until }

POST /api/communities/<slug>/members/<user_id>/unsuspend/ (Admin)
Response 200: { detail }

POST /api/communities/<slug>/members/<user_id>/remove/ (Admin)
Response 204

POST /api/communities/<slug>/moderators/assign/ (Admin)
Body: { user_id }

Response 201: MembershipSerializer

Errors: 400 (max moderators reached)

POST /api/communities/<slug>/moderators/remove/ (Admin)
Body: { user_id }

Response 204

POST /api/communities/<slug>/admins/assign/ (Admin)
Body: { user_id }

Response 201: MembershipSerializer

Errors: 400 (max admins reached)

GET /api/communities/<slug>/manage/members/ (Admin)
Response 200: paginated full member roster

GET /api/communities/<slug>/manage/members/<user_id>/warnings/ (Moderator)
Response 200: paginated warning history for the user

GET /api/communities/<slug>/manage/analytics/ (Admin)
Response 200: { member_count, moderator_count, admin_count, pending_posts, approved_posts, rejected_posts, suspended_members }

Moderation endpoints
POST /api/moderation/reports/ (Auth + Verified)
Body: { content_type, object_id, reason, details? }

Response 201: ReportDto

Errors: 400 (content not found), 409 (already reported)

Throttle: report_submit — 30/hour

GET /api/moderation/queue/flags/ (Staff)
Response 200: paginated unreviewed flags, sorted by severity then recency

GET /api/moderation/queue/reports/ (Staff)
Response 200: paginated unresolved reports

POST /api/moderation/flags/<id>/resolve/ (Staff)
Body: { note? }

Response 200: FlagDto

POST /api/moderation/reports/<id>/resolve/ (Staff)
Body: { note? }

Response 200: ReportDto

POST /api/moderation/content/<type>/<id>/status/ (Staff)
Body: { status, note?, auto_resolve? }

Response 200: { content_type, object_id, status, flags_resolved?, reports_resolved? }

Status: approved | flagged | removed

Side effect: notifies the content author (only on actual status change)

Notifications endpoints
GET /api/notifications/ (Auth)
Query params: unread=true (optional filter)

Response 200: paginated notifications

json
{
  "id": 123,
  "type": "comment",
  "masked_title": "New comment on your post",
  "body": "Some comment text",
  "link": "/posts/abc-123/",
  "actor_info": {
    "type": "anonymous",
    "display": "Anonymous",
    "clickable": false,
    "username": null,
    "avatar_url": null
  },
  "target_is_anonymous": true,
  "is_read": false,
  "created_at": "2026-12-15T..."
}
GET /api/notifications/unread-count/ (Auth)
Response 200: { count: 3 }

POST /api/notifications/<id>/read/ (Auth, owner)
Response 200: { is_read: true }

POST /api/notifications/read-all/ (Auth)
Body: { before? } (optional ISO datetime)

Response 200: { marked_read: 5 }

DELETE /api/notifications/<id>/ (Auth, owner)
Response 204

GET /api/notifications/preferences/ (Auth)
Response 200: { email_comments, email_letters, email_digest, push_comments, push_letters }

PATCH /api/notifications/preferences/ (Auth)
Body: partial preference updates

Response 200: updated preferences

Push token endpoints (mobile)
See 10-mobile-readiness.md.

Settings endpoints
GET /api/settings/account/ (Auth)
Response 200: { email, username, display_name, full_name, auth_provider, is_verified, date_joined, last_active }

GET/PATCH /api/settings/privacy/ (Auth)
Body (PATCH): { is_profile_private?, show_in_search?, allow_profile_views? }

Response 200: updated settings

Side effect: is_profile_private syncs to User.is_profile_private (both directions via signal)

GET/PATCH /api/settings/notifications/ (Auth)
Body (PATCH): partial preference updates

GET/PATCH /api/settings/security/ (Auth)
Body (PATCH): { two_factor_enabled?, login_alerts? }

GET/PATCH /api/settings/appearance/ (Auth)
Body (PATCH): { theme?, reduce_motion?, font_size? }

GET/PATCH /api/settings/language/ (Auth)
Body (PATCH): { language }

GET/PATCH /api/settings/data-storage/ (Auth)
Body (PATCH): { auto_save_drafts?, keep_anonymous_history? }

POST /api/settings/data-storage/export/ (Auth)
Response 200: { detail, export_requested_at }

POST/DELETE /api/settings/data-storage/delete/ (Auth)
POST: schedules deletion 30 days out
DELETE: cancels scheduled deletion

GET /api/settings/help/ (Auth)
Response 200: { support_email, faq_url, terms_url, privacy_url, crisis_resources: [...] }

Rate limits summary
Scope	Rate	Applies to
anon	60/hour	Unauthenticated
user	1000/day	Authenticated general
register	10/hour	POST /api/auth/register/
login	20/hour	POST /api/auth/login/
password_reset	5/hour	POST /api/auth/password/reset/, resend verification
oauth	60/hour	POST /api/auth/oauth/
report_submit	30/hour	POST /api/moderation/reports/
post_create	30/hour	POST /api/posts/create/
comment_create	100/hour	POST /api/posts/<id>/comments/create/
letter_send	20/hour	POST /api/posts/<id>/letters/
community_post_create	30/hour	POST /api/communities/<slug>/posts/create/
discussion_message_create	200/hour	POST /api/communities/discussions/<id>/messages/create/
auth_refresh	500/hour	POST /api/auth/refresh/ (mobile-friendly)
auth_me	2000/day	GET /api/accounts/me/ (mobile-friendly)
notification_poll	500/hour	GET /api/notifications/, /unread-count/ (mobile-friendly)
read	5000/day	Feed/read endpoints (mobile-friendly)
When a limit is exceeded, the response is 429 with Retry-After header.