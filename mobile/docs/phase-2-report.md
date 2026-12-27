# Ornder mobile Phase 2

Development on feature/mobile is confined to mobile/. The production site, Django code and deployment configuration are unchanged. Two reproducible server errors prevent release acceptance.

## Coverage

Complete describes implemented client behavior with the evidence below. Device behavior is tracked separately.

| Feature | Status | Scope |
|---|---|---|
| Email registration and sign-in | Complete | Validated forms, password reveal, submission guards, persistent errors and shared feedback |
| Verification and resend | Complete | Masked hint, 60-second minimum resend delay, manual check, check on return and 30-second active checks. Verified viewer required even for staff |
| Recovery and reset | Complete | Django request and confirmation, token validation, new password login tested in isolation |
| Sign-out and account switching | Complete | Local deletion, best-effort remote revocation, account-scoped stores and sign-in again |
| Access refresh and restoration | Blocked | Single-flight client, memory access and SecureStore replacement. Django rejects the second rotation |
| Reboot and keychain behavior | Unverified | Requires signed device builds |
| Google and Apple | Partial | Credential acquisition and ID-token exchange implemented. Native builds, provider enrollment and accepted audiences required |
| Home and Saved | Complete | Four Home tabs, infinite FlatList, cancellation, pull-to-refresh, loading skeletons, empty states, retries and cached avatars |
| Categories, intent and content | Complete | Ordinary posts have no media fields. Community media is separate |
| Love, Me Too and save | Complete | Independent server toggles, optimistic counts and rollback. Server returns toggle state. Aggregate changes by other viewers arrive on a new page fetch or refresh |
| Letter sending | Complete | Anonymous composer with 500-character limit. Inbox remains a preview |
| Profile and Stand With | Partial | Public identity and bio, shared badges and relationship writes. Full profile tabs and companion management deferred |
| Post detail | Partial | Feed-authorized snapshot and paginated top-level comments. Uncached detail fails. Comment creation and reply threads deferred |
| Delete post | Blocked | Owner confirmation calls the affected detail view. DELETE shares the failing queryset. No live destructive test |
| Report, block, copy and share | Partial | Integrated with confirmation or form as appropriate. Share uses an Ornder app link. Device and moderation acceptance outstanding |
| Navigation and notifications | Partial | Original tab order and Create modal, profile menu, unread count and read-only type/time summaries. Actor and body withheld. Full inbox, notification routing and publishing deferred |
| Shared time and privacy | Complete | Existing one-clock formatter, defensive identity masking and no anonymous profile lookup |
| Keyboard, native gestures, lifecycle and exact visual parity | Unverified | Native controls and safe areas implemented. Device tests required |

## Server handoff

Run `python -B tests/backend.py` from mobile with the backend Python dependencies and SimpleJWT blacklist installed. The test environment used Django 6.0.10, DRF 3.18.3, SimpleJWT 5.5.1 and PyJWT 2.15.1. Dependencies can be isolated in the ignored .audit-python directory. The harness uses the adjacent Django modules, isolated SQLite memory tables, generated credentials, local mail stubs and blocked requests delivery. It bypasses deployment settings and uses DRF page size two. The run intentionally exits nonzero until both defects are fixed.

1. Register, resend and verify an ordinary account. Login and POST the returned refresh field to `/api/auth/refresh/`. POST the replacement refresh to that same endpoint. With rotation and blacklisting enabled the first call succeeds and the second gives 401. In `apps/authentications/views.py`, RefreshView mutates the JTI before blacklisting. Blacklist the incoming JTI before mutation, issue a distinct token with fresh JTI, iat and exp, persist the new outstanding token and return the new pair. Make concurrent reuse fail atomically. Test original rejection, two consecutive successful rotations, then logout and rejection of the latest credential. Align cookie read, write and clear names and paths. Issuance uses tenderr_refresh while reads and clearing reference unheard_refresh. Preserve the native JSON contract.
2. Authenticate a verified viewer, GET `/api/posts/`, then GET `/api/posts/{id}/` for an approved public row. HTTP 500 reproduces in PostDetailView.get_queryset in `apps/posts/views.py` where models.Q is undefined. Import django.db.models or import Q and use it directly. Apply the same viewer block filtering as the feed alongside approval and ownership rules. Test both directions of a block, removed and pending content, owner-only soft deletion and 404 after removal for other viewers.
3. Unverified ordinary users received 403 from accounts/me, posts and accounts/me/stand-with. A second client consumed the verification token and the original bearer then fetched a verified viewer. Staff bypass exists server-side. Audit all protected routes independently. Configure trusted email links for verification and reset. A link never signs a user in. Native verification requires explicit submission.
4. Anonymous rows in the fixture contained no username or avatar. Private author serialization can include identifying display text and avatar URLs. Remove unauthorized fields at serialization and check saved posts, comments and notifications for blocked actors. Mobile strips private and anonymous author metadata and omits notification actor text. Test private and blocked cases against staging before release.
5. Use an approved HTTPS Django root ending in /api/. Configure public Google web and iOS client IDs via EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, register Android signing identity and iOS URL scheme, enable Apple capability and verify server audiences for both providers. Never ship provider secrets. Validate email delivery, CORS and cookie behavior independently.

## Integrated endpoints

All paths below are relative to the configured API root and use trailing slashes.

| Method | Paths |
|---|---|
| POST | auth/register/, auth/login/, auth/oauth/, auth/refresh/, auth/logout/, auth/email/verify/, auth/email/resend/, auth/password/reset/, auth/password/reset/confirm/ |
| GET | accounts/me/, accounts/me/stand-with/, accounts/profile/{username}/, notifications/, notifications/unread-count/ |
| GET | posts/?tab={for_you,most_discussed,latest,recommended}&page=N, posts/saved/, posts/{id}/, posts/{id}/comments/ |
| POST | posts/{id}/react/, posts/{id}/save/, posts/{id}/letters/, accounts/{username}/stand-with/, accounts/{username}/block/, moderation/reports/ |
| DELETE | posts/{id}/ |

## Validation

- Strict TypeScript, ESLint, 17 Node tests, Expo Doctor 20/20 and Expo dependency checks passed. Tests use mocked adapters and vaults for cancellation, cooldown, concurrent rotation, account switching, recovery from network failure, verification gating and storage failures. Pure tests cover elapsed time boundaries, masking and optimistic rollback.
- Isolated Django passed registration, login, verification and resend, permission checks, all four tabs across two pages, anonymous masking, both reactions on and off, save and unsave, Stand With and undo, letter sending, logout revocation and password reset followed by login. The two failures above remain open.
- Android, iOS and web exports completed with Expo SDK 55. Device startup, OS reboot, native keyboard and background gestures, provider login, push, actual mail, staging and production were not tested.
- npm audit returned 20 moderate and six high findings after three moderate findings were removed. See the [per-package audit](dependency-audit.md) for the affected ranges, paths, advisories and remediation decisions.

## Development browser

Start Metro with `npx expo start --web --clear --localhost --port 8091`. With Chrome available and the isolated Python dependencies installed, run `node tests/preview.mjs`. Playwright substitutes an invalid HTTPS test origin in the served development bundle in memory and bridges browser requests to Django APIClient through pipes. This exercises actual views and serializers without contacting a deployed server. It does not exercise TLS, native secure storage or deployed CORS.

Chrome loaded Expo web, switched light, dark and system modes, and passed document-width checks for sign-in and Home at 320, 360, 375, 390 and 414 logical pixels. Login, Home, browser refresh control, both reactions, save and unsave, Latest, anonymous rows, cached detail, comment loading, back navigation and logout succeeded. The extended run opened a public profile, toggled Stand With, observed the Unity Badge back on Home, signed out, registered a second account, resent verification and checked the cooldown. Home remained inaccessible until a separate Django client verified the new email. The next poll opened Home with the previous badge absent. Local storage contained no JWT-shaped value. Browser memory resets on reload. No provider SDK is loaded on web. A separate unmodified setup-mode Chrome session retained entered text through a temporary sign-in heading edit via Fast Refresh. The edit was reverted immediately. Native pull gestures require device acceptance.

## Changed files

- App configuration and dependencies in app.json, app.config.js, package.json, package-lock.json, eslint.config.js and .gitignore. Added expo-apple-authentication, expo-clipboard, Google Sign-In 17 and development-only playwright-core. Scoped semver overrides preserve Expo 55.
- Routes under app/(app) for the layout, Home, Saved, notifications, post/[id] and user/[username].
- src/api/client.ts, auth/session.ts, auth/native.web.ts, auth/validation.ts, components/Identity, Kit, Providers and its web adapter, ThemeChoice, providers/Feedback and Viewer, screens/Auth and Section, theme.ts, utils/links.ts and feed/Card, Home, List and store.
- tests/backend.py, preview.mjs, foundation.test.ts and feed.test.ts. README and docs for architecture, backend, endpoints, inventory, parity, validation, dependency review and this report.

## Next phase

Resolve the two Django defects and run device acceptance first. Then finish publishing, comments and replies, inboxes, full profiles and Explore. Keep the [parity roadmap](parity.md) as the acceptance checklist.
