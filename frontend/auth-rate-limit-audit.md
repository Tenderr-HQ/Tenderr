# Ornder authentication and request-rate audit

15 December 2026 | Frontend only | Backend inspected read-only

## Findings

The checked-out Django configuration charges ordinary authenticated requests against one shared daily budget. A 429 observed on `/api/accounts/me/` can therefore be caused by activity elsewhere. The backend developer reported production 429s. We did not access live traffic, production accounts, settings, credentials or Redis.

The existing profile cache coalesced many browser calls, but had no expiry. The page guard and email flow used a separate request path. The cache inferred cooldowns from English error text. Server proxy checks added a fresh profile lookup ahead of almost every protected operation. Even when Chrome recorded no profile reads during navigation, Django still received them. Login and registration explicitly refreshed the router after replacing the route. Rapid focus events bypassed the normal verification polling delay. Open discussions fetched every message page every five seconds.

## Measurements from the initial remediation

The baseline included the pending notification changes. The same local production-mode Next.js harness ran before and after the rate changes. Chrome counted browser API requests. An isolated fetch fixture counted upstream paths at the Django boundary without recording bodies, credentials or headers. Each pair below gives **browser / upstream** counts. These are local results. Network timing and server process distribution can affect batching.

| Scenario | Before /me | After /me | Before all API calls | After all API calls |
|---|---|---|---|---|
| Sign in and settle on /home | 1 / 6 | 1 / 2 | 5 / 10 | 5 / 6 |
| Five client navigations | 0 / 5 | 0 / 4 | 5 / 10 | 5 / 9 |
| Five rapid focus events while pending | 5 / 5 | 0 / 0 | 5 / 5 | 0 / 0 |

The route sequence was /saved, /my-posts, /notifications, /settings and /home. The second upstream lookup at bootstrap authorizes a burst of protected requests. The four remaining navigation lookups also enforce authorization. Login plus navigation dropped from 11 to 6 upstream viewer requests.

With the real waiting component and a simulated clock, two minutes produced **4 browser and 4 upstream** scheduled reads. One hour produced **120 at each boundary**, excluding bootstrap. The old staged schedule implies up to 30 and 141 scheduled checks respectively at zero latency, before focus events. Those two earlier polling estimates come from code. They were not timed measurements. The old schedule eventually slowed to two minutes, so very long waits can now cost more.

## Final pass measurements

These counts compare the previous remediation build with this final pass using the same production-mode fixture and route sequence. Each pair gives browser / mocked upstream counts. The upstream fixture records actual requests leaving Next.js. It does not execute Django or prove a write succeeded in production.

| Scenario | Prior /me | Final /me | Prior all API calls | Final all API calls |
|---|---|---|---|---|
| Sign in and settle on /home | 1 / 2 | 1 / 2 | 5 / 6 | 5 / 6 |
| Five client navigations | 0 / 4 | 0 / 4 | 5 / 9 | 5 / 9 |
| Four sequential POSTs (join, leave, create discussion, username) | 0 / 4 | 0 / 0 | 4 / 8 | 4 / 4 |
| Five rapid focus events while pending | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

The four POSTs no longer generate separate viewer lookups. The remaining navigation checks protect paths without equivalent Django permissions. The final pass changes lib/api/{accounts,client,errors,rate-limit}.ts, lib/hooks/useUnreadNotifications.ts, components/auth/VerificationGate.tsx, both verification and password reset forms, the data proxy, tests/{auth-browser.mjs,auth-security.test.ts,auth-upstream.cjs,notifications.mjs,rate-browser.mjs,rate-limit.test.ts} and this audit. The wider inventory below includes earlier work.

## Backend evidence

- `backend/config/settings/base.py:190-218,285` configures JWT authentication, AnonRateThrottle and UserRateThrottle. `production.py:69` uses Redis for the default cache. `backend/apps/accounts/views.py:46-63` uses IsAuthenticated for MeView without a throttle override. DRF keys the authenticated user scope by primary key at **1,000/day** across endpoints using the defaults. Multiple sessions and devices share this budget. The anonymous throttle skips authenticated requests.
- Anonymous default requests encounter 60/hour plus UserRateThrottle's anonymous identity fallback. DRF get_ident uses X-Forwarded-For or REMOTE_ADDR according to proxy configuration. No explicit NUM_PROXIES override was found. The frontend does not pass through arbitrary client IP headers. Check whether unrelated clients share the same deployed egress identity.
- `backend/apps/authentications/throttles.py:1-20` and `views.py:104,140,164,350,373` set registration 10/hour, login 20/hour, OAuth 60/hour and password reset 5/hour. These classes inherit AnonRateThrottle. Resend uses PasswordResetThrottle but requires authentication, so that class normally skips the request. Do not assume a five-per-hour resend ceiling. Rates named for posts, letters, reports, comments and community activity alone do not activate per-view throttles.
- Inspected DRF 3.18.3 locally. `rest_framework/throttling.py` uses a sliding request history. `exceptions.py:237` rounds the wait up and `views.py:92` emits Retry-After in seconds when available. The deployed rate, gateway behavior and actual headers remain unconfirmed.

## Current-user inventory

Paths below are relative to frontend. Ordinary consumers use getCachedMe, with one in-memory viewer and one outstanding request per browser session context. Refresh is on demand after five minutes. A browser timer drops the stored snapshot ten minutes after its last successful update without cancelling in-flight work. No React Query dependency, separate useCurrentUser provider or automatic global profile refresh on reconnect was found.

| Location | Purpose |
|---|---|
| `lib/api/accounts.ts:31-110` | Sole browser GET for accounts/me. Explicit checks and ordinary consumers join the same promise. A caller can cancel its subscription. Reset aborts transport and rejects stale generations. |
| `components/auth/VerificationGate.tsx:23-66` | Validate identity and verification before protected children mount. The guard persists on ordinary navigation. Direct URLs and reloads require authorization. |
| `app/(auth)/verify-email/VerifyEmailForm.tsx:24-49,80-176` | Read session around public link submission and poll pending status. One immediate transition can consume a fresh response for up to five seconds. The same pending identity must become verified for automatic entry. |
| `components/layout/Header.tsx:40`, `components/layout/AccountMenu.tsx:32` | Avatar, identity and roles. Sidebar, mobile navigation and dashboard layout make no separate profile calls. |
| `components/posts/PostCard.tsx:157`, `CreatePostModal.tsx:210`, `StandWith.tsx:63` | Ownership, comment and composer identity, and relationship context. The relationship list is separate from the viewer. |
| `app/(dashboard)/profile/page.tsx:137`, `settings/page.tsx:151`, `settings/edit-profile/page.tsx:44,180` | Profile display, editing and reading back changes. |
| `app/user/[username]/page.tsx:157`, `app/moderator/layout.tsx:24` | Compare viewer to profile owner, or check staff UI eligibility. Staff permissions still belong to Django. |
| `components/communities/v2/hub.tsx:53,83` | Partition the hub cache by viewer. Hub data can refresh after one minute on focus independently of viewer freshness. |
| Under `app/(dashboard)/communities`, `discussions/[id]/page.tsx:132`, `[slug]/discussions/page.tsx:70`, `[slug]/discussions/create/page.tsx:50` | Membership, identity and discussion controls. The message poll does not call the viewer directly. |
| `proxy.ts:7-22`, `app/api/proxy/[...path]/route.ts:12-113`, `lib/server/viewer.ts:1-45` | Server calls for login/signup redirects with access and no next destination, direct profile reads and protection of other data calls. Prefetch skips the login probe. |

Avatar, username, sessions, companions, deactivation and StandWith subpaths are different requests. Profile PATCH and username responses update the shared cache directly. Avatar changes, privacy updates and deactivation invalidate it. Successful login, registration, OAuth, logout, password reset and cross-tab account changes reset viewer state. The reset-password form now relies on the successful reset action to clear the viewer once. Confirmed expiration or verification denial clears stale identity. Reading notifications, reacting, posting, commenting, using StandWith, opening communities and navigating never invalidate it.

## Cooldowns and session safety

- The Axios session adapter checks the longest known deadline immediately before dispatch, including after a browser lock wait. Integer seconds and HTTP dates are supported. Durations round up with a 60-second fallback for missing or invalid values. API errors retain 429 and retry seconds separately from 401, 403, server errors, network failures and cancellation.
- Only scheduling metadata is stored in memory and localStorage. Successful sign-in selects a quota partition derived from a digest of the user ID. No profile, password or JWT is persisted by the scheduler. Tabs read the shared deadline before dispatch. Storage-disabled contexts retain memory-only coordination. Protected data calls share a user bucket. Login, registration, OAuth and password reset have separate buckets. Default anonymous auth endpoints share a bucket. Unknown operations use endpoint keys. A refresh throttle also blocks the initiating operation.
- Both Next API routes return normalized 429s promptly, including non-JSON errors and refresh throttling. Authentication refresh remains bounded to missing credentials or explicit pre-view JWT rejection. A throttle never initiates login, session deletion or an additional refresh. Explicit user logout retains existing local sign-out behavior even if upstream revocation is unavailable. There is no automatic write retry on 429. Concurrent identical JSON submissions share a promise. Multipart and independently cancellable requests retain their existing UI controls and separate lifecycles.
- Server requests with the same hashed access credential collect for 25 ms **before** checking authorization. They share the fresh response only while in flight. No completed positive decision is cached. Bounded, process-local negative maps suppress throttled credentials, including refresh attempts. These maps cannot grant access or coordinate separate serverless instances.
- Only specific Django routes with IsAuthenticated and IsEmailVerified skip redundant proxy preflight. These include notification preferences GET/PATCH, mark-one/all POST, notification DELETE, POST reaction, save, letter send and StandWith. The final pass adds POST accounts/me/username and POST communities/{slug}/join, leave and discussions/create. These require both permissions in `backend/apps/accounts/views.py:65-75` and `backend/apps/communities/views.py:165-190,471-478`. See `backend/apps/notifications/views.py:67-146`, `posts/views.py:262-330,412-430`, `accounts/views.py:142-161` and `authentications/permissions.py:10-29`. Django checks email_verified_at. The proxy retains verification-specific 403 handling. Other paths still require fresh checks, including public Django reads, notification list/count and general profile PATCH. Browser profile freshness cannot authorize server calls.
- Throttled protected bootstrap shows the automatic retry time and a switch-account action without mounting content. After bounded network retries the gate offers a manual retry. Verification uses a 30-second visible wait after each response, suppresses premature focus checks and backs off on failures. Hidden tabs pause. Completion, unmount and session changes stop the loop. The existing toast provider handles feedback. A confirmed matching account continues via router.replace("/home").

## Retry inventory

Neither react-query nor @tanstack/react-query appears in npm ls --all, the application providers or active hooks. The example in lib/api/explore.ts is commented out. There is no QueryClient configuration or override. Axios has no general retry interceptor. Browser locks serialize session changes and first access after expiry. Server credential refresh and a single retry after explicit pre-view JWT rejection are separate from rate-limit recovery. Neither network failures nor throttling replay a mutation.

- The protected gate retries network and 500/502/503/504 failures after one and two seconds. The verification screen uses 30, 60, 120 and 240 seconds for those failures. Exhaustion or permanent errors stop automatic retries and allow manual checking. A missing session ends the wait. Retry-After takes priority over transient backoff. A link submission is independent of polling.
- Scheduled reads respect the shared deadline. Ordinary callers receive the normalized failure immediately and can try again once eligible. No waiting serverless jobs or deferred mutation queue are created.
- The shared inbox requests the badge every five visible minutes, or the list and badge every three minutes plus a minute per additional loaded page. Focus is coalesced for 15 seconds. A rapid hide/show restores scheduling. Each read has a separate failure budget of three transient retries at 30, 60 and 120 seconds. Permanent failures pause the affected read until explicit retry or a fresh store. Session expiry stops both. Notification data never uses viewer freshness.
- Regular background reads below run on their own intervals. Focus, cross-tab invalidation and explicit user actions can request fresh data but cannot override the shared throttle.

## Background activity and changed files

The pending notification work already shares one inbox across the header and sidebar. This change coalesces focus bursts, keeps notification polling separate from viewer reads and deduplicates matching concurrent calls. Floating letters now check every five visible minutes and require 30 seconds of staleness on focus. Moderator counts and queues skip hidden polls and refresh every five minutes. Open discussions check messages every 30 visible seconds instead of five. The tradeoff is slower background updates. Long discussions still fetch multiple message pages. These changes cannot create missing Django notification records. See [the separate notification audit](notification-system-audit.md).

Files involved in this rate-limit change, in addition to this report, are grouped below. Earlier notification edits remain in the working tree.

- Browser data and auth code in `lib/api/{accounts,auth,client,errors,rate-limit,session-client,settings}.ts` and `lib/hooks/useUnreadNotifications.ts`.
- Server code in `lib/server/{session,viewer}.ts`, `proxy.ts`, `app/api/auth/[...action]/route.ts` and `app/api/proxy/[...path]/route.ts`.
- Auth UI in `components/auth/VerificationGate.tsx`, `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`, `app/(auth)/reset-password/ResetPasswordForm.tsx` and `app/(auth)/verify-email/VerifyEmailForm.tsx`. Login and registration no longer force a second router refresh.
- Polling in `components/letters/FloatingLetter.tsx`, `app/moderator/layout.tsx`, `components/moderator/queue.tsx` and `app/(dashboard)/communities/discussions/[id]/page.tsx`.
- Test scripts in `package.json`, `tests/auth-browser.mjs`, `tests/auth-upstream.cjs`, `tests/auth-security.test.ts`, `tests/rate-limit.test.ts`, `tests/rate-browser.mjs`, `tests/verification.mjs`, `tests/notifications.mjs` and `tests/stand-with.mjs`.

## Verification results

| Check | Outcome |
|---|---|
| TypeScript, production build and git diff --check | Passed |
| ESLint | 0 errors, 27 warnings |
| test:auth | 19/19, including throttled refresh, authenticated denial and per-credential batching |
| test:rate-limit | 7/7, including raw 429 responses with session headers, transient retry limits, 5, 60, 900 and 3,600 seconds, HTTP date, missing/invalid header, competing deadlines, cancellation, stale account responses, TTL, network recovery and duplicate submissions |
| test:rate-browser | Passed request counts, reload, second tab, simulated hour, network outage, 503 backoff, recovery, 403 pause and pending-session expiry |
| test:auth-browser and test:verification | Passed mobile and desktop, expiration/restore, account switching, hidden tab, cross-device link, resend, OAuth fixture and sign-out |
| test:notifications, test:communities, test:stand-with and test:toasts | Passed, including independent badge denial, manual recovery, hidden polling and cooldowns. StandWith initially asserted before its menu permission lookup finished. The test now waits for the action, then checks the original icon and behavior. |
| test:timestamps, test:email, toast unit tests | 4/4, 5/5 and 3/3 respectively |

Browser tests used Chrome and isolated fixtures. Run the production build before browser suites and run auth and verification serially on loopback port 3497. Rate measurements use port 3496. No production quota was consumed, accounts created or real emails sent.

## Backend dependencies and rollout

1. Confirm the deployed revision and verification permissions for each delegated method before rollout. Require both authentication and verified email on all protected Django operations, especially notification list/count, profile writes, account data and currently public app-only reads. Retain the authenticated GET of the viewer for pending verification. Remove remaining preflights only after those guarantees exist.
2. Consider a lightweight, independently scoped authenticated status endpoint or an equivalent authoritative session signal. A continuously visible 30-second waiter alone can consume 1,000 requests in about 8 hours 20 minutes. Multiple devices, other activity and proxy checks reduce that time. No server throttle was changed.
3. Confirm actual Redis keys, scope, deployed limits, trusted proxy identity, resend behavior, and Retry-After forwarding at the gateway. Monitor counts by route, response status, authenticated scope and server instance. Exclude tokens and user content from traces.
4. With approved staging fixtures, verify a throttled viewer retains cookies, other tabs wait, a different account can sign in, and a pending user cannot fetch protected data. Compare browser requests and upstream checks through login, five navigations, notification polling and a verification transition. Use injected 429 responses rather than exhausting real quotas.
5. Compare production 429 rates, upstream viewer volume, latency and successful recovery after deployment. No production remediation or notification generation fix has been verified.
