# Data Models

Complete reference for every model in the Ornder backend.

## accounts

### `User`

The single user model. Uses UUID primary key, email as the login identifier.

| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unguessable — appears in URLs |
| `email` | EmailField, unique | Login identifier, lowercased on save |
| `username` | CharField(30), unique | Display handle, validated by regex |
| `display_name` | CharField(60) | Human-friendly name |
| `first_name`, `last_name` | CharField(60) | Standard name parts |
| `avatar` | ImageField | Cloudinary URL in prod |
| `bio` | CharField(200) | Short bio |
| `is_profile_private` | Boolean | When True, profile is hidden from strangers |
| `is_verified_admin` | Boolean | Community admin badge |
| `accepts_companion_requests` | Boolean | If False, can't receive companion requests |
| `email_verified_at` | DateTime, nullable | Set on email verification. NULL = unverified |
| `is_active` | Boolean | False = deactivated |
| `is_staff` | Boolean | Django admin access |
| `date_joined` | DateTime | — |
| `last_login_ip` | GenericIPAddress | Audit |
| `last_active` | DateTime | Updated on activity |
| `last_user_agent` | CharField(255) | Login-alert email context |

**Properties:** `full_name`, `is_private`
**Methods:** `can_be_viewed_by(viewer)`

### `StandWith`

Private one-way bookmark. The target is NEVER notified.

| Field | Type |
| :--- | :--- |
| `stander` | FK User (who stands with) |
| `target` | FK User (who is stood with) |
| `created_at` | DateTime |
| **Constraint** | `unique_together = ('stander', 'target')` |

**Privacy:** Only the stander sees the row. No API endpoint exposes the reverse direction.

### `Companion`

Mutual connection requiring acceptance.

| Field | Type | Notes |
| :--- | :--- | :--- |
| `initiator` | FK User | Who sent the request |
| `recipient` | FK User | Who received it |
| `status` | CharField(10) | `pending`, `accepted`, `declined` |
| `created_at` | DateTime | — |
| `responded_at` | DateTime, nullable | When recipient responded |

**Constraint:** `unique_together = ('initiator', 'recipient')`

**Deletion rules:** Blocking a user cascades deletes companion rows in both directions.

### `Block`

One-way block.

| Field | Type |
| :--- | :--- |
| `blocker` | FK User |
| `blocked` | FK User |
| `created_at` | DateTime |

**Cascade:** Blocking deletes any StandWith or Companion rows in either direction.

### `AvatarUpload`

Historical avatar audit.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `file` | ImageField |
| `size_bytes`, `width`, `height` | Integer |
| `is_current` | Boolean |
| `created_at` | DateTime |

### `UserSession`

Session audit log.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `ip` | GenericIPAddress |
| `user_agent` | CharField |
| `created_at` | DateTime |
| `ended_at` | DateTime, nullable |

### `UserDeactivationLog`

Audit of deactivation requests.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `reason` | CharField(255) |
| `requested_ip` | GenericIPAddress |
| `scheduled_deletion_at` | DateTime |
| `hard_deleted_at` | DateTime, nullable |
| `created_at` | DateTime |

## authentications

### `OAuthAccount`

Links a User to a Google/Apple identity.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `provider` | `google` / `apple` |
| `provider_uid` | String (provider's user ID) |
| `provider_email` | Email |
| `raw_data` | JSONB (full provider response) |
| `last_login_at` | DateTime |

**Constraint:** `unique_together = ('provider', 'provider_uid')`

### `EmailVerificationToken`

One-time token for email verification.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `token` | CharField(64), unique |
| `expires_at` | DateTime (24h TTL) |
| `used_at` | DateTime, nullable |
| `created_at` | DateTime |

### `PasswordResetToken`

One-time token for password reset.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `token` | CharField(64), unique |
| `expires_at` | DateTime (1h TTL) |
| `used_at` | DateTime, nullable |
| `requested_ip` | GenericIPAddress |
| `created_at` | DateTime |

### `LoginAttempt`

Audit of login attempts (success + failure).

| Field | Type |
| :--- | :--- |
| `email` | EmailField |
| `ip` | GenericIPAddress |
| `success` | Boolean |
| `user_agent` | CharField |
| `created_at` | DateTime |

## posts

### `Post`

A feed item.

| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | — |
| `author` | FK User | Real author — never exposed for anonymous posts |
| `is_anonymous` | Boolean | Controls `author_info` rendering |
| `content` | TextField(2000) | — |
| `intent` | CharField(20) | `vent`, `advice`, `similar`, `talk` |
| `category` | CharField(20) | `love`, `life`, `mental_health`, `family` |
| `allow_comments` | Boolean | If False, hide comments + show support bar |
| `status` | CharField(10) | `pending`, `approved`, `flagged`, `removed` |
| `is_removed` | Boolean | Soft delete |
| `created_at`, `updated_at` | DateTime | — |

**Privacy:** `author` FK is never exposed via API when `is_anonymous=True`.

### `Comment`

One-level-deep reply to a post.

| Field | Type |
| :--- | :--- |
| `post` | FK Post |
| `author` | FK User |
| `parent` | FK Comment, nullable | For replies only (1 level deep) |
| `is_anonymous` | Boolean |
| `content` | TextField(1000) |
| `status` | Moderation status |
| `is_removed` | Boolean |
| `created_at` | DateTime |

**Reply depth:** replies cannot have replies. Enforced in the view.

### `Reaction`

Toggleable reaction to a post.

| Field | Type |
| :--- | :--- |
| `post` | FK Post |
| `user` | FK User |
| `reaction_type` | `love` / `me_too` |
| `created_at` | DateTime |

**Constraint:** `unique_together = ('post', 'user', 'reaction_type')`

### `AnonymousLetter`

One-way private message to a post's author.

| Field | Type |
| :--- | :--- |
| `post` | FK Post |
| `sender` | FK User |
| `is_sender_anonymous` | Boolean |
| `content` | TextField(500) |
| `is_read` | Boolean |
| `created_at` | DateTime |

**One per post per sender.** Sender cannot reply — the author cannot respond.

### `SavedPost`

Private bookmark of a post.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `post` | FK Post |
| `created_at` | DateTime |

## communities

### `Community`

A curated hub.

| Field | Type |
| :--- | :--- |
| `id` | UUID (PK) |
| `name` | CharField(100), unique |
| `slug` | SlugField, unique |
| `description` | TextField |
| `banner`, `icon` | ImageField |
| `website_url`, `twitter_url`, `instagram_url`, `linkedin_url`, `discord_url` | URLField |
| `is_official` | Boolean |
| `admins` | M2M User |
| `moderators` | M2M User |
| `created_at`, `updated_at` | DateTime |

**Caps:** `MAX_ADMINS = 5`, `MAX_MODERATORS = 10`.

### `CommunityMembership`

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `community` | FK Community |
| `role` | `admin`, `moderator`, `member` |
| `source` | `organic`, `invite`, `admin` |
| `is_suspended` | Boolean |
| `suspended_until` | DateTime, nullable |
| `suspension_reason` | CharField |
| `joined_at` | DateTime |

**Constraint:** `unique_together = ('user', 'community')`

### `CommunityPost`

A post or article inside a community.

| Field | Type |
| :--- | :--- |
| `kind` | `post` / `article` |
| `title` | CharField(300) — required for articles, forbidden for posts |
| `content` | TextField |
| `media` | FileField |
| `media_type` | `image` / `video` / `none` |
| `is_admin_post` | Boolean |
| `is_pinned`, `is_archived`, `is_anonymous` | Boolean |
| `status` | `pending` / `approved` / `rejected` |
| `rejection_reason` | CharField(255) |
| `moderated_by` | FK User, nullable |
| `moderated_at` | DateTime, nullable |

**Auto-approve:** admins and moderators' posts skip the `pending` state.

### `CommunityPostComment`

| Field | Type |
| :--- | :--- |
| `post` | FK CommunityPost |
| `author` | FK User |
| `parent` | FK Comment, nullable |
| `content` | TextField(1000) |
| `is_anonymous` | Boolean |
| `is_removed` | Boolean |
| `removed_by` | FK User, nullable |
| `removed_reason` | CharField |

### `Discussion`

Admin-created, time-boxed topic.

| Field | Type |
| :--- | :--- |
| `community` | FK Community |
| `admin` | FK User (the creator) |
| `title`, `description` | CharField / TextField |
| `is_sensitive` | Boolean (trigger warning) |
| `is_archived` | Boolean |
| `close_at` | DateTime — auto-close timer |
| `status` | `open` / `closed` |

**Property:** `is_active` — True when status is `open` and `close_at > now`.

### `DiscussionMessage`

Flat chronological message in a discussion.

| Field | Type |
| :--- | :--- |
| `discussion` | FK Discussion |
| `author` | FK User |
| `content` | TextField(1000) |
| `is_anonymous` | Boolean |
| `is_removed` | Boolean |
| `removed_by`, `removed_reason` | Audit |

### `CommunityWarning`

| Field | Type |
| :--- | :--- |
| `membership` | FK CommunityMembership |
| `issued_by` | FK User |
| `reason` | CharField(255) |
| `created_at` | DateTime |

**Auto-suspension:** 3 warnings within 7 days → 3-month suspension.

## moderation

### `ModerationFlag`

A flag on a piece of content.

| Field | Type |
| :--- | :--- |
| `content_type` | `post` / `comment` / `message` / `user` |
| `object_id` | String (UUID) |
| `severity` | `low` / `medium` / `critical` |
| `reason` | CharField(255) |
| `score` | Float, nullable |
| `source` | `perspective` / `crisis_keyword` / `manual` |
| `is_reviewed` | Boolean |
| `reviewed_by` | FK User, nullable |
| `reviewed_at` | DateTime, nullable |
| `created_at` | DateTime |

### `Report`

User-submitted report.

| Field | Type |
| :--- | :--- |
| `reporter` | FK User |
| `content_type` | `post` / `comment` / `message` / `user` |
| `object_id` | String |
| `reason` | `harassment`, `hate`, `self_harm`, `violence`, `spam`, `misinformation`, `other` |
| `details` | TextField(1000) |
| `is_resolved` | Boolean |
| `resolved_by` | FK User, nullable |
| `resolved_at` | DateTime, nullable |
| `resolution_note` | CharField |

**Constraint:** `unique_together = ('reporter', 'content_type', 'object_id')`

## notifications

### `Notification`

| Field | Type |
| :--- | :--- |
| `user` | FK User (recipient) |
| `actor` | FK User, nullable (who triggered) |
| `type` | `comment`, `reaction`, `letter`, `discussion`, `moderation`, `system` |
| `title` | CharField(120) |
| `body` | CharField(300) |
| `link` | CharField(255) — relative URL |
| `target_is_anonymous` | Boolean — controls actor masking |
| `is_read` | Boolean |
| `email_sent_at` | DateTime, nullable |
| `created_at` | DateTime |

### `NotificationPreference`

| Field | Type |
| :--- | :--- |
| `user` | OneToOne User |
| `email_comments`, `email_letters`, `email_digest` | Boolean |
| `push_comments`, `push_letters` | Boolean |

### `PushToken`

Mobile push token.

| Field | Type |
| :--- | :--- |
| `user` | FK User |
| `provider` | `expo` / `fcm` / `apns` |
| `token` | CharField(255), unique |
| `device_id`, `device_name`, `os`, `app_version` | CharField |
| `is_active` | Boolean |
| `last_used_at`, `created_at` | DateTime |

## settings

### `UserSettings`

OneToOne with User. Contains preferences across 7 categories.

| Category | Fields |
| :--- | :--- |
| Privacy | `is_profile_private`, `show_in_search`, `allow_profile_views` |
| Security | `two_factor_enabled`, `login_alerts` |
| Appearance | `theme`, `reduce_motion`, `font_size` |
| Language | `language` |
| Data & storage | `auto_save_drafts`, `keep_anonymous_history`, `export_requested_at`, `delete_scheduled_at` |

## Entity relationship summary

User ──────┬──── 1:1 ── UserSettings
├──── 1:N ── Post
├──── 1:N ── Comment
├──── 1:N ── Notification
├──── 1:N ── CommunityMembership
├──── M:N ── Community (via admins/moderators M2M)
├──── 1:N ── StandWith (as stander)
├──── 1:N ── Companion (as initiator or recipient)
└──── 1:N ── Block (as blocker or blocked)

Post ──────┬──── 1:N ── Comment
├──── 1:N ── Reaction
├──── 1:N ── AnonymousLetter
└──── 1:N ── SavedPost

Community ─┬──── 1:N ── CommunityMembership
├──── 1:N ── CommunityPost
└──── 1:N ── Discussion

Discussion ──── 1:N ── DiscussionMessage