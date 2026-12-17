# Feature parity roadmap

Use the [route and module checklist](web-inventory.md) with this behavior checklist. Checked entries cover foundation code. Product acceptance requires authenticated staging tests on Android and iOS. No other client or server code is imported at runtime.

## Phase 1 · Foundation

- [x] Native Expo Router, strict TypeScript, Android and iOS bundles, five navigation tabs, modal composition entry, protected history and auth screens.
- [x] Original assets, Inter, Lucide, web palettes, safe areas, keyboard handling, native controls, global feedback, relative time, verified account and Unity SVG primitives.
- [x] Session-aware transport, SecureStore adapter, lifecycle listeners, relationship lookup, unread count, anonymous identity guard and link allowlist.
- [x] Inventory of existing web routes, shared UI, exported types, client operations and Django routes.
- [ ] Real-device and staging acceptance. The current placeholders do not constitute product parity.

## Phase 2 · Validate accounts and build a read-only feed

- [ ] Exercise real registration, login, unverified denial, resend, email link, forgot/reset, offline restoration, two successive rotations, logout, session expiry and different-account login. Use controlled staging credentials and confirm roles with accounts/me.
- [ ] Add provider credential acquisition after Google and Apple audiences are confirmed. Validate cancellation, returning users and new verified users. Google is present on the web sign-in screen. Apple has transport support.
- [ ] Reproduce home tabs, including For you, Most discussed, Latest and Recommended. Add paginated FlatList, pull-to-refresh, offline and empty states, loading skeletons and deduplication.
- [ ] Port PostHeader, author and category presentation, intent, expanded content, deep-linked post detail, timestamps and information menu. Verify anonymous, private, system, own, blocked and verified-admin cases. Sample category cards have no reliable identity contract.
- [ ] Check native back gestures, interrupted requests, large text, screen readers, small displays, tablet safe areas and both themes. Measure list frame performance and requests.

## Phase 3 · Publishing, engagement and discovery

- [ ] Create modal, categories, post intent, anonymity, comments toggle, validation and moderation feedback. Respect ownership for My posts and archive actions.
- [ ] Love and Me Too reactions, optimistic rollback, saved feed, comments dialog, one-level replies, anonymous comments and replies. Preserve timestamps and counts. Never auto-replay toggle writes.
- [ ] Anonymous letter composer, inbox, selected-letter route, unread floating entry, read state and letter dialog. Never reveal senders.
- [ ] Explore discovery, trending topics and communities, search history, people, posts and community results, debouncing and cancellation. Clear personal history on account changes.
- [ ] Copy link, native share, report and block actions with existing permission checks.

## Phase 4 · Profiles and relationships

- [ ] Self profile, public profile, private profile restrictions, Posts and About, community membership, profile edit, avatar upload/history, username and companion counts.
- [ ] Accepted companions, incoming accept/decline, outgoing request and cancel, suggested members, conflict recovery and blocked accounts.
- [ ] Extend the shared set with pending flags, rollback and guarded reconciliation via POST accounts/<username>/stand-with/. Undo through the profile menu or post tools. No public counts or supporter list.
- [ ] On an eligible profile, replace the button with a 24px shield in a 44px control. Elsewhere place 16px after existing verification on cards and 14px on comments, replies, messages and notifications. Verify across all shared surfaces and after account switches.

## Phase 5 · Communities

- [ ] Hub discovery, suggestions, trending articles, membership and directory, join/leave, community details, administrator disclosure, links, post/article tabs and pin state.
- [ ] Create posts and articles with supported media, article formatting and safe native content rendering. Validate upload and moderation responses. Add comments, replies, anonymous options and permitted removal. Keep unavailable community reactions and letters disabled.
- [ ] Discussions, starter identities, create and close, scheduled deadlines, separate countdown logic, messages, reporting and allowed removal.
- [ ] Match communities-v2 permissions. Non-suspended members can publish. Staff can publish and review within server-granted scope. Never show pending/rejected content to regular viewers. Respect can_moderate and can_delete. Restrict pin and management to permitted admins. Staff identities follow existing posting rules.
- [ ] Management overview, analytics, roster pagination and search, warning history, suspension, removal, moderator assignment and demotion, administrator assignment, caps and server denial handling.

## Phase 6 · Notifications, preferences and safety

- [ ] Inbox, preview, unread count, filters, overlapping pages, mark read, mark all, delete and error rollback. Share one store. Reconcile on foreground and respect cooldowns. Keep letter, comment, system, private and moderation masks. Preserve authorized actor images.
- [ ] Add opt-in native push registration and removal only after the backend contract exists. Validate notification opens in cold, warm, logged-out and wrong-account states. Add approved content paths to native intents and configure verified HTTPS links.
- [ ] Settings overview, account privacy, notification preferences, security, appearance, text size, language, data storage/export, deletion and cancellation, account deactivation and support. Defer the email-change, password-change and session-revocation demos pending real contracts.
- [ ] Public help, terms, privacy policy, guidelines and problem reporting. Keep server email delivery on the server.
- [ ] Global moderator navigation requires is_staff, separate from community roles and is_verified_admin. Port queue filters, flags, reports, triage, resolution and content status. Never infer identities from queue previews.
- [ ] Final device regression, accessibility, offline recovery, session isolation, dependency review, signed builds and store privacy declarations.
