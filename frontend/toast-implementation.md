# Ornder frontend toast migration

## Architecture and scope

The existing root in `app/layout.tsx` mounts one `Notifications` under `Providers`. Its Sonner 2.0.8 instance survives App Router navigation. The client subscribes to the 48rem media query with a server snapshot. A modal observer moves the same host into a native modal dialog so its notification region remains reachable above the backdrop. The styles use Ornder surface, text, border and accent variables, semantic icons and the existing spinner.

`lib/toast.ts` exposes success, error, warning, info, loading, promise, apiError, update and dismiss. Default IDs combine status and sanitized message. Repeated feedback updates the existing card. Settings saves reuse an operation ID from loading to completion. Success lasts 3 seconds, information 4, warnings 5 and errors 6. Loading persists until completion. Sonner supplies the live region, hover and focus handling, keyboard shortcuts and swiping. The stack shows up to three cards.

## Changes to feedback

- Auth forms use toasts for credentials, registration, validation, verification, resend, password recovery and OAuth outcomes. Login errors are generic. Password recovery preserves the account-neutral response. Hard redirects store only a logout or expiration flag for one-time feedback after navigation.
- Native invalid events are captured at the document. One submission focuses the first invalid control, marks it invalid and produces one toast. The indicator clears on input. Manual validation remains in place. Threshold-based article warnings only fire when the relevant threshold is crossed.
- Post, comment, letter, companion, report and moderation actions no longer insert temporary message blocks. Saving, sharing and publishing use the shared utility. StandWith and other routine reactions keep their visual state and show errors on failure.
- Communities uses shared request and confirmation handling. Retry buttons, membership and authorization rules, return links, limits, suspensions and moderation decisions remain in the existing flows.
- Profile and settings use toasts for uploads, validation and saves. Local email changes, password validation, demo session removal and problem reporting explicitly describe their local behavior. No new backend capabilities, endpoints or production responses were added.
- API normalization preserves status, structured validation fields and reset recovery signals. It distinguishes timeouts and connectivity, handles 400, 401, 403, 404, 409, 422, 429 and server failures, and filters technical or sensitive messages. Unexpected formats use generic fallbacks. Component handlers own announcements. The interceptor handles the existing session redirect without broadcasting every failed request or background retry.

## What remains on the page

Recovery destinations for email verification, password reset and inbox instructions retain headings and next actions. Unavailable features, unsupported moderation routes, partial reply availability, disabled controls, required notes, privacy disclosures, account restrictions, membership and report status, password rules, counters, empty states, loading indicators, retry controls, destructive confirmations and notification history remain functional UI. No changes to backend contracts or delivery services were made.

## Verification

Chrome ran locally with intercepted API fixtures and no real transactional email. The toast suite checks layout geometry at 320, 360, 375, 390, 414, 640, 768, 1024, 1280 and 1440 pixels and resizes back to mobile. It checks 16px mobile top and side spacing at zero safe-area inset and 24px desktop right and bottom spacing. CSS adds the device top inset and accounts for lateral safe areas. It also checks stacking, wrapping, duplicate prevention, form height, first invalid focus, keyboard dismissal, the polite live region, route changes, both themes, loading transitions, incorrect credentials, network errors, failed and successful registration, password mismatch, password reset, email verification, profile changes and post creation.

The Communities suite exercises membership, publishing, permissions, moderation errors within dialogs, discussions, timestamps and recovery. StandWith covers headers, responsive controls, privacy, rollback, saving, reactions and opening letters. Automated accessibility checks cover DOM semantics and keyboard behavior. Actual screen reader speech, physical notches, real credentials and live backend behavior were not tested.

### Final workspace results

| Check | Result |
| --- | --- |
| TypeScript with --noEmit | Passed |
| ESLint | Passed with 29 warnings and zero errors |
| Next.js production build | Passed, 57 of 57 static pages generated |
| npm run test:toasts | Passed, 3 unit tests and the Chrome scenarios above |
| npm run test:communities | Passed, including explicit join, leave and delete feedback |
| npm run test:stand-with | Passed |
| npm run test:timestamps | 4 passed |
| npm run test:email | 5 passed |
| git diff --check | Passed |

The responsive checks passed at all ten widths. The initial Chrome pass revealed first-field focus and 640px positioning issues. Both were fixed and retested. A concurrent edit to the auth mapping briefly prevented TypeScript from running. The duplicate object key changed independently during verification. The results above are from the working frontend. The concurrent refresh endpoint change is outside this migration and was not tested against Django.

## Files in the toast change

Paths are relative to frontend. The list excludes concurrent edits to the auth and proxy route handlers and earlier unrelated work. This report is `toast-implementation.md`.

- `app/(auth)/forgot-password/page.tsx`
- `app/(auth)/login/page.tsx`
- `app/(auth)/reset-password/ResetPasswordForm.tsx`
- `app/(auth)/signup/page.tsx`
- `app/(auth)/verify-email/VerifyEmailForm.tsx`
- `app/(dashboard)/communities/[slug]/discussions/create/page.tsx`
- `app/(dashboard)/communities/[slug]/discussions/page.tsx`
- `app/(dashboard)/communities/discussions/[id]/page.tsx`
- `app/(dashboard)/create-post/page.tsx`
- `app/(dashboard)/home/page.tsx`
- `app/(dashboard)/letters/page.tsx`
- `app/(dashboard)/my-posts/page.tsx`
- `app/(dashboard)/notifications/page.tsx`
- `app/(dashboard)/profile/companions/page.tsx`
- `app/(dashboard)/profile/page.tsx`
- `app/(dashboard)/saved/page.tsx`
- `app/(dashboard)/settings/account-security/page.tsx`
- `app/(dashboard)/settings/active-sessions/page.tsx`
- `app/(dashboard)/settings/appearance/page.tsx`
- `app/(dashboard)/settings/change-password/page.tsx`
- `app/(dashboard)/settings/data-storage/page.tsx`
- `app/(dashboard)/settings/edit-profile/page.tsx`
- `app/(dashboard)/settings/help/page.tsx`
- `app/(dashboard)/settings/language/page.tsx`
- `app/(dashboard)/settings/notifications/page.tsx`
- `app/(dashboard)/settings/privacy/page.tsx`
- `app/(dashboard)/settings/security/page.tsx`
- `app/globals.css`
- `app/help/report-problem/page.tsx`
- `app/post/[id]/page.tsx`
- `app/user/[username]/page.tsx`
- `components/Notifications.tsx`
- `components/auth/EmailFlowCard.tsx`
- `components/communities/community-card.tsx`
- `components/communities/community-list.tsx`
- `components/communities/v2/community-detail.tsx`
- `components/communities/v2/create-content.tsx`
- `components/communities/v2/hub.tsx`
- `components/communities/v2/manage.tsx`
- `components/communities/v2/post-detail.tsx`
- `components/communities/v2/shared.tsx`
- `components/companions/companion-controls.tsx`
- `components/layout/AccountMenu.tsx`
- `components/layout/DashboardLayout.tsx`
- `components/layout/ExplorePanel.tsx`
- `components/layout/Header.tsx`
- `components/letters/FloatingLetter.tsx`
- `components/moderator/queue.tsx`
- `components/moderator/report-content-button.tsx`
- `components/moderator/triage.tsx`
- `components/posts/CreatePostModal.tsx`
- `components/posts/PostCard.tsx`
- `components/posts/PostCardTools.tsx`
- `components/posts/StandWith.tsx`
- `components/ui/Input.tsx`
- `lib/api/client.ts`
- `lib/api/errors.ts`
- `lib/toast.ts`
- `package.json`
- `tests/communities.mjs`
- `tests/stand-with.mjs`
- `tests/toast-errors.test.ts`
- `tests/toasts.mjs`
