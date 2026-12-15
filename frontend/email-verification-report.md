# Mandatory email verification

## Authentication and navigation

Registration uses Django's existing email flow. Password and OAuth logins follow the returned verification status. A missing or false flag leads to /verify-email. A protected page mounts only after an uncached GET /api/accounts/me/ returns an identity and is_email_verified set to true. Django computes that field from email_verified_at. Failed checks keep the page closed.

The root guard covers the feed, profiles, posts, communities and their nested routes, discussions, notifications, letters, saved items, Explore, creation, settings, moderation and future application pages. Only the landing page, help tree, login, signup, password recovery and verification are public. The moderator layout still checks staff privileges. The guard stays mounted during navigation within the protected tree. The Next.js data proxy independently checks every protected operation, including writes to accounts/me, and rejects anonymous access. Concurrent checks for the same access credential share only an in-flight request.

## Waiting and recovery

The waiting page masks the address and offers resend with a 60-second cooldown and account switching via logout. Django can accept registration despite a delivery failure, so the page makes no delivery guarantee. Invalid, expired and reused links have a common recovery path. Session loss requires login again. The existing global toast provider handles feedback.

Visible tabs check every four seconds for the first 75 checks, then every 15 seconds through check 120, then every two minutes to conserve Django's 1,000 requests per user per day. Background tabs pause. Focus, visibility and cross-tab messages trigger fresh checks subject to backoff and Retry-After. A matching pending identity becoming verified stops polling, replaces the cached viewer, shows one success toast and replaces the history entry with /home.

POST /api/auth/email/verify/ is public and returns a message without an account ID. A signed-out device gets a success page and login link. An already verified browser can explicitly continue with its own session. A different pending account stays blocked. Each device uses its own HttpOnly cookies and no verification token becomes a login credential. The existing session refresh, origin checks, cookie settings, redirect validation, response allowlists and email templates remain in place.

## Django dependencies observed in read-only review

The Next.js proxy protects its own callers. Django still issues ordinary credentials to pending users. Direct Django clients need equivalent enforcement.

- Keep authenticated GET /api/accounts/me/ available for status. MeView currently uses IsAuthenticated alone. Require IsEmailVerified for PUT and PATCH. Consider limiting pending GET responses to identity, email and status.
- Add IsEmailVerified alongside IsAuthenticated on /api/accounts/me/sessions/ and /api/accounts/me/stand-with/ and other protected account operations.
- GET /api/posts/, /api/posts/<uuid>/, /api/posts/<uuid>/comments/, /api/communities/, /api/communities/hub/ and /api/communities/<slug>/ allow public reads. For app-only content require IsAuthenticated and IsEmailVerified while preserving object, membership and staff checks. Apply the verified requirement by default across protected views and review explicit permission overrides.
- Preserve registration, login, OAuth, logout, refresh, password recovery, public verification and authenticated POST /api/auth/email/resend/ as appropriate exceptions. Keep resend throttling. Consider a separate throttle for pending status reads. Proxy verification adds latency and consumes the shared quota until Django enforces verification directly. Multiple windows and devices share the quota.

## Files changed under frontend

- app/(auth)/login/page.tsx, app/(auth)/signup/page.tsx and app/(auth)/verify-email/VerifyEmailForm.tsx handle sign-in, waiting and links.
- components/auth/VerificationGate.tsx, app/layout.tsx, app/(dashboard)/layout.tsx, app/moderator/layout.tsx and proxy.ts centralize access checks and redirects.
- app/api/auth/[...action]/route.ts, app/api/proxy/[...path]/route.ts, lib/api/accounts.ts, lib/api/client.ts and lib/api/errors.ts handle authorization, cache refresh and throttling.
- package.json, tests/auth-browser.mjs, tests/auth-security.test.ts, tests/auth-upstream.cjs, tests/toasts.mjs and tests/verification.mjs provide isolated coverage.
- email-verification-report.md records this implementation.
- tests/communities.mjs waits for the moderation response before asserting on the recorded write.

## Verification results

- TypeScript --noEmit and the production build passed. ESLint reported 0 errors and 29 warnings. Subsequent targeted lint checks passed.
- Authentication security passed 15/15, email passed 5/5, timestamps passed 4/4 and toast unit tests passed 3/3.
- Chrome verification tests passed at 375 and 1280 pixel widths using separate browser contexts. They covered registration, pending login, protected URLs in a second tab, reload, masking, cooldown, expired links, signed-out phone verification, automatic laptop entry, stopping polling, mismatched identities, same-device verification, simulated visibility changes, account switching and a verified OAuth fixture.
- Existing authentication browser tests passed at both widths after waiting for test requests during browser teardown. Toast, StandWith and Communities browser suites passed. The Communities test initially read a previous write before the optimistic approval request arrived. Waiting for the actual response fixed the timing issue without changing application behavior.
- These were isolated tests. No live OAuth provider, production account, physical phone or email delivery was used. Network outage recovery, pending-session expiry and long-duration rate limiting were not separately exercised end to end.
