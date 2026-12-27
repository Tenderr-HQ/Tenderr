# Backend contract review and Phase 3

## Evidence and limits

Reviewed the [developer contract](backend-mobile-contract.md), sections 1 through 10 and the concluding FAQ. The document combines current behavior with proposals and sample configuration. No production URL, staging credentials, association files or sample token handling were imported.

The evidence comes from Django config/urls.py and the URL tables, models, views, serializers, permissions and services under apps/{authentications,accounts,posts,communities,moderation,notifications}. The Next.js references are lib/api/{auth,accounts,posts,types}, components/posts/{CreatePostModal,PostCard,PostCardTools}, dashboard routes and the auth proxy. Mobile uses src/api, src/auth, src/providers, src/feed, src/utils and the protected Expo Router stack. See [endpoint inventory](endpoints.md) and [backend handoff](backend.md).

## Confirmed contracts and coverage

All paths below are relative to the configured HTTPS /api/ root. Private calls require a verified viewer except where explicitly indicated. DRF lists carry count, next, previous and results. Page numbers start at 1.

| Operation | Request | Response and mobile coverage |
|---|---|---|
| Sign in and register | POST auth/login/ with email, password. POST auth/register/ also requires username, full_name, password_confirm | access and refresh strings plus a user object with UUID id, verification and profile flags. Registration also signals email_verification_required. Both integrated |
| Provider login | POST auth/oauth/ with provider google or apple and id_token | Same pair. Native SDK acquisition exists. Provider setup and acceptance remain outstanding |
| Restore and sign out | POST auth/refresh/ with refresh. POST auth/logout/ with Bearer and current refresh | Rotation returns two strings without user. Logout returns detail. No global logout request |
| Verify | POST auth/email/verify/ with token. POST auth/email/resend/ authenticated with empty body | Verification returns detail. Resend returns 204 or already-verified detail. GET accounts/me/ remains the gate |
| Recovery | POST auth/password/reset/ with email. POST auth/password/reset/confirm/ with token, new_password, new_password_confirm | Generic success prevents address enumeration. Reset requires separate login |
| Accounts | GET accounts/me/, accounts/profile/{username}/ and accounts/me/stand-with/ | MeDto, restricted or viewer-aware profile, paginated targets. Full owner UUID checked before use |
| Relationships | POST accounts/{username}/stand-with/ or block/ with empty body | standing_with or blocked boolean. No relationship request per author |
| Companions | POST accounts/{username}/companion/ and accounts/companions/{integer}/{accept,decline}/ | Relationship has integer id, status, initiated_by_me, peer, created_at, responded_at. 409 conflicts can include companion_id. Profile validation only. Cancel blocked |
| Feed | GET posts/ with tab, page and optional category or intent. GET posts/mine/ and posts/saved/ | Paginated PostDto, including author_info, reactions, nullable comments_count, letters_count, is_mine and is_saved. Saved returns posts directly |
| Publish | POST posts/create/ with content, category, intent, allow_comments, is_anonymous | 201 PostDto, 2,000 characters. Anonymous and comments enabled by default. Reuses Create modal, card store and My posts |
| Detail and management | GET or DELETE posts/{post UUID}/ | PostDto or owner-only soft delete. Both currently fail. Cached authorized records open. No ordinary edit, archive or restore API |
| Conversation | GET posts/{post UUID}/comments/ and posts/comments/{comment UUID}/replies/. POST posts/{post UUID}/comments/create/ with content, is_anonymous and optional parent UUID | Lists or 201 CommentDto. 1,000 characters, one reply level. Check post, parent, allow_comments, can_reply and anonymous OP flags. Reload approved rows after writes |
| Engagement | POST posts/{id}/react/ with type love or me_too. POST posts/{id}/save/ with empty body | toggled and type, or saved boolean. Reuses optimistic updates with rollback |
| Letters | POST posts/{id}/letters/ with content and is_sender_anonymous true. GET posts/letters/inbox/. POST posts/letters/{letter UUID}/read/ | 201 LetterDto, paginated inbox, is_read boolean. 500 characters, no self-send, duplicate returns 409. Inbox drops sender metadata |
| Reports | POST moderation/reports/ with content_type, object_id string, reason and optional details up to 1,000 | Existing menu submits the report. No local moderation decision |
| Notifications | GET notifications/ and notifications/unread-count/ | Paginated notifications with integer IDs and an object containing count. Mobile displays type, time and unread state only. Preferences do not register devices |

## Differences from the developer contract

| Section | Verified interpretation |
|---|---|
| 1. Authentication | Base settings define 30-minute access and 14-day refresh lifetimes. The custom RefreshView does not apply UPDATE_LAST_LOGIN automatically. Its blacklist ordering contradicts the rotation example. Token verification alone cannot authorize a viewer. |
| 2. API index | Compared normalized route templates with the Django inventory. 98 of 100 indexed shapes match. The profile-post collection is missing, and the community directory root is commented out. Django also exposes auth/token/verify/ and posts/explore/. The literal companion cancel route is shadowed. Next.js getUserPosts filters feed data. It cannot guarantee a complete profile history. |
| 3. Push | Registration, device list, per-device removal, remove-all and delivery jobs are proposals. Notifications/{integer}/ supports DELETE only. Do not GET that path for push context. Use a generic lock-screen signal and authorized list retrieval. Never send an actor or private content to the lock screen. |
| 4. Links | Django notification links use /posts/{id}/ while Next uses /post/{id}. The public Next profile is /user/{username} and /profile is self. Next supports /letters/{id}. The native adapter maps supported aliases and drops unknown destinations. Domain verification requires association files on the web host and signed app configuration. |
| 5. OAuth | The only declared request fields are provider and id_token. Backend account linking looks up provider UID then email. Accept only server-allowlisted audiences. Never trust a caller-selected client_id. Mobile retains existing Google Sign-In and Apple SDK paths. |
| 6. Uploads | AvatarUploadSerializer uses ImageField with a 5 MiB cap. The advertised dimension and MIME restrictions are not explicit in that serializer. Community media has a 50 MiB limit, JPEG, PNG, WebP, GIF, MP4, WebM and MOV support. The write serializer accepts kind, title, content, media and is_anonymous. An article needs a title. A normal community post must omit a title. Response also includes community, moderation flags, status, comment metadata and updated_at. No upload on ordinary posts. |
| 7. Privacy | CanViewProfile can reject a stranger with 403 before returning a private stub. A public profile can carry block flags. The blanket advice to trust all raw author fields is unsafe. Staff verification exceptions and permission variation also contradict universal enforcement. |
| 8. Limits | The documented 12 rate values appear in base settings. Registration, login and OAuth attach scoped throttles. Resend uses PasswordResetThrottle, an AnonRateThrottle that skips authenticated callers. The promised per-user resend throttle is not assured. Post views do not attach the advertised write scopes. Refresh without Bearer can be anonymous. Proposed mobile overrides are absent. Keep client cooldowns, active verification checks and demand-driven refresh. Avoid recursive 429 retries and a fixed rotation timer. |
| 9. Account management | Me, username, avatar history, sessions, privacy and data-storage routes exist. Settings has eight top-level reads including help. settings/account/ maps is_verified to is_active, so it cannot replace accounts/me/ and is_email_verified. Deactivate disables the account immediately and creates a 30-day log. Scheduling deletion via settings keeps it active and allows DELETE cancellation. No hard-delete worker verified. Change-password and logout-all examples are proposals. No destructive account action was added. |
| 10. Testing | Treat staging hostnames and seed scripts as illustrative. Only locally isolated Django and Expo preview were used. No deployed test account or provider enrollment was assumed. |

## Other verified contract boundaries

| Endpoint family | Fields and behavior |
|---|---|
| PATCH accounts/me/ | display_name, first_name, last_name, bio. Separate POST accounts/me/username/ takes username. Do not send role or verification flags |
| POST and DELETE accounts/me/avatar/ | Multipart avatar returns 201 history metadata with UUID id, url, dimensions, size, current flag and creation time. GET accounts/me/avatar/history/ is paginated |
| GET accounts/me/sessions/ | Audit rows have UUID id, nullable ip, user_agent, device_type, location, is_active, created_at and nullable ended_at. No per-session revocation handler |
| POST accounts/me/deactivate/ | Optional reason. Immediately disables the account and schedules a deletion log. Distinct from settings scheduling |
| GET and PATCH settings/privacy/ | is_profile_private, show_in_search and allow_profile_views booleans. IsSelfOnly checks authentication. The app still requires email verification |
| POST settings/data-storage/export/ | Returns detail and export_requested_at. The view records the request. Delivery is marked as future work |
| POST and DELETE settings/data-storage/delete/ | Returns detail and delete_scheduled_at or null on cancellation. Do not promise completed erasure |
| POST communities/{slug}/posts/create/ | CommunityPostCreateView returns 201 with the read serializer. The view uses multipart and form parsers. A supplied media file forces is_anonymous false. Keep this behavior explicit before any future upload |
| Notification writes | POST notifications/{integer}/read/ and notifications/read-all/. GET or PATCH notifications/preferences/. These differ from the future push routes |
| Moderation | Verified users can submit reports. Staff authorization for queue and resolution is separate. Never infer moderation privileges from the public badge |

The direct Next.js API helpers are references for shape and user experience. No mobile account, community upload, moderation queue or notification management screens were enabled solely from examples. Production throttles, mail links, file storage and scheduled jobs need deployment-level validation.

## Corrections and security

- The web proxy manages cookies and strips credentials. Native sends JSON directly. Keep only the refresh credential, UUID owner, origin and masked hint in SecureStore. Access stays in process memory. Preview uses volatile memory only. Verification links select a screen and never establish a session. Mobile requires explicit verification even where staff permissions differ.
- Validate the API root again at the Axios boundary. Reject absolute paths, traversal, backslashes and changed origins before attaching authorization. Treat next as a continuation flag only. Regenerate relative URLs using local page numbers. Require TLS and no redirects at the gateway because native redirect handling varies by adapter.
- Share a single refresh promise and cooldown. Retry a failed read once. Never replay a write automatically. Reset outstanding work and viewer caches on logout. A separate login remained usable after logout. Remote revocation is best effort if offline or throttled.
- Account, post, letter and comment IDs are UUID strings. Companion rows are positive safe integers. Do not coerce numeric strings. The new guards check session owner, profile and embedded relationship data, content links and thread boundaries.
- Anonymous and private records never yield a profile key. Private Django author_info may expose an avatar and username in display. Strip those values before use. Exclude all sender fields from letter UI and state. Server should redact restricted identities and enforce parent visibility on reply and comment reads.
- Ordinary PostCreateSerializer has five fields and no file. The Django create docstring says posts/ but urls.py and Next.js use posts/create/. Avatar uploads accept avatar images up to 5 MiB. Community posts have a separate media file contract and force public identity with media. Neither enables attachments on ordinary posts.
- Creation may enter moderation. PostDto and CommentDto omit approval status. The UI acknowledges submission and queries server lists. MyPostsView includes owner records without an explicit removal filter. Do not infer publication, removal or approval. The viewer store reconciles the comment total after all top-level pages have loaded, including the server's reply counts. Fetching posts again also refreshes totals.
- Native installation identity is a lazily generated expo-crypto UUID saved separately in SecureStore. It is independent of device names, OS builds, users and provider tokens. Web returns null. No permission prompt, token upload or device API call occurs. Keychain survival across reinstall is platform-dependent.
- Provider audiences must match GOOGLE_CLIENT_ID and APPLE_CLIENT_ID on Django. Validate signed builds, nonce handling, account linking and cancellation before rollout. The verified HTTPS link adapter is dormant pending an approved origin, app identifiers and deployed domain association files. No production configuration changed.

## Outstanding backend work

1. RefreshView currently changes the JTI before blacklisting. Blacklist the submitted token before mutation, persist a distinct outstanding replacement, reject old-token reuse atomically and test two rotations followed by logout. Align tenderr_refresh issuance with unheard_refresh reads and clearing. Ensure a cookie cannot override the current native session.
2. PostDetailView references models.Q without importing models. Import Q correctly, apply viewer block and removal checks and test GET, owner DELETE, non-owner denial and subsequent visibility. Filter removed items from My posts or expose explicit moderation and removal state.
3. The generic companion action route captures cancel before the dedicated cancel view. Move the literal route first or constrain the action matcher. Test initiator cancellation, recipient denial and already-resolved requests.
4. Supply a push registration and revocation contract with account binding, installation scope, token refresh and redacted payloads. Keep ordinary logout scoped to the current installation. Agree verified link hosts, email paths, OAuth audiences and staging test access.
5. Reconcile refresh revocation after password reset and deactivation with the tests below. Require active accounts and revocable server-side token state before issuing replacements. Deleting outstanding rows alone does not create blacklist entries.

## Regression evidence

Run python -B tests/backend.py inside mobile with the isolated dependencies described in [Phase 2](phase-2-report.md). This uses real Django views in SQLite memory, intercepted mail and no deployment credentials. The script deliberately exits nonzero when any of the server regression checks fails. The Phase 3 fixture changes roll back before the browser bridge starts.

- Passed registration, unverified 403 gates, separate-client verification, recovery, login, current-session revocation and another session refreshing successfully.
- Passed all four feed tabs, pagination, masking, both reactions, saving, Stand With, anonymous letter delivery, text publication, length validation, owner listing, comments, one-level replies, nested reply rejection, disabled comments, inbox authorization and marking a letter read.
- Reproduced replacement refresh 401, approved post GET 500, owner DELETE 500 and initiator cancel 404 routed to CompanionRespondView.
- A refresh issued before reset still worked after password reset (200). An inactive account received 401 on accounts/me/ but 200 on refresh. These are distinct from the replacement-token failure.
- No production or staging requests, physical-device tests, signed provider flows, push delivery or installed verified links were exercised.

## Mobile validation

- Strict TypeScript and ESLint passed. All 24 Node tests passed, including hostile pagination URLs, malformed IDs, shared cooldowns, verification gating, session ownership, rollback and elapsed time boundaries.
- Expo Doctor passed 20 of 20 checks and Expo reported compatible dependencies. Android, iOS and web bundle exports completed. These checks do not establish native installation or delivery behavior.
- Run the local Expo server on port 8091 and execute `node tests/preview.mjs` with Chrome and the isolated Django dependencies available. The harness substitutes a test-only HTTPS origin in the browser response and forwards requests to Django through a private pipe. It never configures a production host.
- Chrome passed the Expo web flow against isolated Django with no captured console or page errors. It exercised sign-in, themes, widths 320 through 414, refresh, reactions, save, public profile and Unity Badge changes, authorized detail, comment and reply submission, publication, My posts, letter retrieval and read state, logout, second-account registration, resend and cross-client verification. The second viewer entered Home without inheriting the first viewer's badge. Browser checks cover local UI and API behavior only.
