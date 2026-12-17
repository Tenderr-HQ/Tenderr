# Ornder Unity Badge implementation and coverage audit

## What changed

The frontend now uses the supplied purple shield SVG in the existing Stand With flow. The badge is visible to the verified viewer for eligible identities. It carries the accessible name "You stand with this person". The SVG is hidden from assistive technology inside its labelled wrapper. Noninteractive badges have no tab stop. They follow the name and any existing verified-admin mark, before metadata.

The checked-out public profile had companion controls only. There was no Stand With or Standing with button to match pixel for pixel. The new action occupies the first slot in the existing ProfileHeader action area, before companion controls. The inactive button uses the existing heart motif. When active, the same button shows just the 24px shield within a minimum 44px target. The name has no duplicate badge. Hover and focus show the tooltip. Click, Enter, Space or Down Arrow opens a one-item menu. Escape and selection restore trigger focus. Outside pointer interaction and focus leaving the control dismiss it. No existing confirmation step was present.

The old shared ring was defined only in components/posts/PostHeader.css. Removing that stylesheet, its import, the data-stand-with attribute and the old hidden description retires the outline across PostCard, post detail, search post results and community post/article headers. Normal avatar borders, avatar data hooks, focus outlines, verification marks and unrelated rings remain.

## Relationship state and privacy

- The existing account cache publishes a minimal verified viewer identity when the authenticated account changes. Clearing it disposes the previous list, subscriptions to browser events and broadcast channel. Normal same-account viewer refreshes reuse the list.
- The existing useStandWith hook owns one lazily created list per viewer in each tab. GET /api/accounts/me/stand-with/?page=N follows successive pages through the last next marker. A complete snapshot reconciles removals. An incomplete fetch cannot clear existing relationships. A failure on first load leaves unknown identities unbadged. Viewer-aware public profile flags can seed missing state while the snapshot is unavailable.
- The existing POST /api/accounts/<username>/stand-with/ toggle is shared by profile and post menus. Pending state locks repeat submissions and updates subscribers optimistically. The returned boolean settles the state. Failed writes restore the prior value and use global error feedback. Successful writes show a global success toast. The existing HTTP client retains responsibility for cooldowns. Pending writes and revisions protect newer changes from older list requests.
- The cross-tab BroadcastChannel sends only a change signal. Other open tabs reload their own authorized pages. Concurrent refreshes are coalesced. Browser back-forward cache restoration also triggers a reload. No polling or persistent relationship store was added. Browsers without BroadcastChannel need a reload for changes made in a different tab.
- The list is scoped by viewer ID. The join uses explicitly exposed, case-normalized usernames, which are also the profile and toggle keys. AuthorInfo lacks a user ID. Self checks also use IDs where available. Usernames can change, so an already open page can retain an old author snapshot until fresh content arrives.
- Anonymous flags take precedence over author fields. AuthorInfo must be public and clickable. Private, blocked, system, masked and self identities are excluded where those fields apply. Community rosters use the same exposed usernames as their profile links. NotificationInbox keeps its defensive comment mask, anonymous letters and strict target_is_anonymous check. System and moderation events are excluded. No attempt is made to reconstruct a hidden identity.

## Coverage

"Verified" means that a browser fixture exercised the specified badge behavior. The other implemented rows share tested code but lack a dedicated positive assertion for that exact route or state. List means the authenticated paginated lookup above. Profile means GET /api/accounts/profile/<username>/.

| Route or component | Badge placement | Relationship source | Implementation status | Limitation |
|---|---|---|---|---|
| /user/[username], ProfileStandWith | 24px action only | Profile + list + toggle | Implemented and verified | New action slot as described above |
| /home, PostCard and PostHeader | 16px after verification | List + post menu profile lookup | Implemented and verified | Chrome fixtures |
| /saved, PostCard | 16px beside author | List + toggle | Implemented and verified | Toggle exercised on saved route |
| /user/[username] post cards | 16px beside author | List | Implemented but not fully tested | Profile action tested separately |
| /post/[id], PostHeader and AuthorChip | 16px beside author | List | Implemented and verified | Public fixture |
| /post/[id] comment articles | 14px beside name | List | Implemented and verified | Detail shows reply counts |
| PostCard comments dialog and expanded replies | 14px beside name | List | Implemented and verified | One reply level |
| PostCard reply composer | 14px by reply target | List | Implemented but not fully tested | No dedicated composer assertion |
| /explore and dashboard ExplorePanel, people and post results | 16px after existing verification | List | Implemented and verified | Desktop panel tested, dedicated route uses the same component |
| /profile/companions, accepted Peer rows | 16px beside name | List | Implemented and verified | Cross-tab removal and addition tested |
| /profile/companions, incoming requests and suggested people | 16px in Peer | List | Implemented but not fully tested | Shared Peer tested on accepted list |
| /user/[username], outgoing request status | Existing 24px profile slot | Profile + list | Implemented but not fully tested | No separate outgoing list |
| /notifications, NotificationInbox | 14px before handle | List | Implemented and verified | Public reactions tested, comments and letters masked |
| Header NotificationPreview popover | 14px in NotificationInbox | List | Implemented but not fully tested | Preview tested with masked rows |
| /communities, hub discovery and trending articles | 16px in CommunityPostHeader | List | Implemented and verified | Includes repeated authors |
| /communities/[slug] and /communities/[slug]/posts, CommunityDetail | 16px in shared post and article headers | List | Implemented but not fully tested | No separate badge assertion per tab or review state |
| /communities/[slug], administrators disclosure | 16px after admin name | List | Implemented but not fully tested | Roster username required |
| /communities/posts/[id], post and article detail | 16px in CommunityPostHeader | List | Implemented and verified | Public post and article tested |
| Community post and article comments, replies and reply target | 14px in CommunityAuthor or composer | List | Implemented but not fully tested | Anonymous and reply flows exercised |
| /communities/[slug]/manage/members, member details | 16px in roster and details | List | Implemented and verified | Details asserted |
| /communities/[slug]/manage/moderators, roster and assignment picker | 16px beside name | List | Implemented and verified | Selection verified by accessible name |
| Management confirmation dialog | 14px beside visible handle | List | Implemented but not fully tested | Warning text has no target name |
| /communities/[slug]/discussions, starter preview | 14px by starter | List | Implemented but not fully tested | Requires public admin_info |
| /communities/discussions/[id], starter | 14px in AuthorChip | List | Implemented but not fully tested | No separate participant roster |
| /communities/discussions/[id], messages | 14px in CommunityAuthor | List | Implemented and verified | Public and anonymous flows exercised |
| /profile, /my-posts, account menu, settings, edit and create forms | None on self | Self exclusion | Not applicable | Other people in comment dialogs covered above |
| /letters, /letters/[id], FloatingLetter, letter dialogs | None | No public sender rendered | Not applicable | Preserve anonymous presentation |
| /category/[slug] | None | Local samplePosts only | Not applicable | No API endpoint or authorized identity. Never match sample handles to real accounts |
| /moderator/queue, /moderator/content/[type]/[id], community warning issuers | None | Moderation exclusions | Not applicable | Queue omits author identities. Warning issuer is moderation metadata |
| Search history, Explore hub snippets, community cards and analytics | None | No user rendered | Not applicable | Text, communities or counts only |
| Stand With and supporter lists, standalone outgoing list, archive list, direct messages, reaction rosters, separate discussion staff lists | None | No such UI | Not applicable | No new product features created |

## Files

Created components/identity/UnityBadge.tsx, components/profile/ProfileStandWith.tsx and this audit. Removed components/posts/PostHeader.css.

Modified files, relative to frontend:

- app/(dashboard)/communities/[slug]/discussions/page.tsx
- app/(dashboard)/profile/companions/page.tsx
- app/post/[id]/page.tsx
- app/user/[username]/page.tsx
- components/NotificationInbox.tsx
- components/communities/v2/community-detail.tsx
- components/communities/v2/manage.tsx
- components/communities/v2/post-detail.tsx
- components/communities/v2/shared.tsx
- components/identity/author-chip.tsx
- components/layout/ExplorePanel.tsx
- components/posts/PostCard.tsx
- components/posts/PostHeader.tsx
- components/posts/StandWith.tsx
- lib/api/accounts.ts
- tests/communities.mjs
- tests/notifications.mjs
- tests/stand-with.mjs

## Validation and limitations

The tests used isolated local Next production builds and intercepted API fixtures in Chrome via Playwright. The tests made no production writes or deliberate production rate-limit requests.

| Check | Result |
|---|---|
| TypeScript, tsc --noEmit | Passed |
| ESLint, npm run lint | 0 errors, 27 warnings. 23 image-element warnings, two unused variables and two hook dependency warnings in existing reaction code |
| npm run build | Passed, 57 static pages generated |
| tsx --test tests/*.test.ts | 33 passed, including authentication, rate limits, timestamps and toast behavior |
| tests/stand-with.mjs | Passed. Optimistic add and removal, duplicate prevention, rollback after 403 in both directions, verified and Unity marks together, private and anonymous exclusions, profile keyboard controls, comments and replies, refresh, two-tab updates and viewer reset |
| tests/notifications.mjs | Passed. Public actor badges, masked comments, anonymous letters, preview, unread counts, rollback, read and delete synchronization, polling and cooldown behavior |
| tests/communities.mjs | Passed. Hub, post and article behavior, comment flows, moderation, public discussion message, member details, moderator selection and timestamps |
| Request volume | 100 post headers in a fresh viewer session used two GET requests for a two-page relationship list and zero public profile lookups |
| Responsive Chrome | 320, 360, 375, 390, 414, 768 and 1440 CSS pixels. Feed assertions checked long-name truncation, avatar shape and absence of the outline, 16px icons, verification, timestamp alignment and overflow in both themes. The profile check measured the 24px icon, minimum 44px target, one header badge, menu bounds, Escape focus restoration and activation at these widths |
| git diff --check | Passed |

The old browser fixtures expected an avatar ring, no profile action, outdated search text, a desktop preview control and a hub refresh button. The revised tests use the current search field, mobile preview and community refresh event. The hub focus assertion now compares request counts before and after focus because both the dashboard Explore panel and the hub can request initial data.

There was no live Django integration run, physical-device or screen-reader session, or Safari or Firefox run. The account isolation test dispatched the session-change event and loaded a second fixture viewer. It did not authenticate with real credentials. Stand With rollback was exercised with 403 responses. Transport failure and 429 behavior rely on the same catch path and the shared client tests. During repeated runs, menu and avatar geometry checks intermittently failed during transitions. The tests now wait for route entry and sidebar resizing before measuring.

## Backend handoff

No backend changes are required for the currently rendered public identities. No eligible surface was found that lacked a usable authorized lookup key. The sample category page would need real API-backed posts with privacy-filtered author_info before it could participate. There is no category API call on this page. Public letter sender UI is absent. Keep the notification comment safeguard pending independent verification of historical and current notification anonymity. No backend, environment, commit or push changes were made.
