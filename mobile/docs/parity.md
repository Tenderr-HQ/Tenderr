# Feature parity roadmap

Use the [route and module checklist](web-inventory.md) with this behavior checklist. Checked entries cover foundation code. Product acceptance requires authenticated staging tests on Android and iOS. No other client or server code is imported at runtime.

## Phase 1 · Foundation

- [x] Native Expo Router, strict TypeScript, Android and iOS bundles, five navigation tabs, modal composition entry, protected history and auth screens.
- [x] Original assets, Inter, Lucide, web palettes, safe areas, keyboard handling, native controls, global feedback, relative time, verified account and Unity SVG primitives.
- [x] Session-aware transport, SecureStore adapter, lifecycle listeners, relationship lookup, unread count, anonymous identity guard and link allowlist.
- [x] Inventory of existing web routes, shared UI, exported types, client operations and Django routes.
- [ ] Real-device and staging acceptance. The current placeholders do not constitute product parity.

## Phase 2 - Authentication and Home

- [x] Email flows, verification polling, resend cooldown, provider SDK entry points and protected session state.
- [x] Four feed tabs, pagination, refresh, skeletons, retry, saved posts, reaction toggles, letter sending, reporting, public profile and shared Stand With.
- [x] Cached post detail, top-level comments, Home header, masked notification summaries and browser development adapter.
- [ ] Fix rotation and uncached detail on Django. Validate delete, provider audiences, private profile policy, device persistence, native keyboard, gestures and accessibility on staging. See [Phase 2](phase-2-report.md).

## Phase 3 - Publishing and engagement

- [x] Native text composer with category, intent, comments and default anonymity. No attachment field on ordinary posts.
- [x] Reuse cards, menus and the viewer store in My posts and authorized detail. Show approved comments and one level of replies with separate anonymity controls.
- [x] Anonymous letters, paginated inbox, selected-letter expansion when loaded and recipient read state.
- [ ] Resolve uncached detail and owner deletion on Django. No ordinary post editing route. Confirm moderation state and visibility after removal.
- [ ] Verify provider audiences, domain associations and installation-scoped push contracts. Resolve refresh, reset, deactivation and cancellation regressions in the [contract review](backend-contract-review.md).
- [ ] Device acceptance, Explore discovery, unread letter entry and staging validation for moderation, sharing and blocks.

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
