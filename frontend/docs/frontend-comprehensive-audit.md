# Ornder frontend audit

## Phase 2 update

See [Phase 2 remediation](frontend-phase-2.md) for the current dependency, email, settings, privacy and accessibility work. FE-09 is resolved. The previous six backend failures remain. The [handoff](backend-issues-handoff.md) adds BE-07 report submission, BE-08 session schema and BE-09 export delivery. Production acceptance remains on hold. The counts and file list below are the Phase 1 baseline.

## Phase 1 decision

Hold production acceptance. The local production build succeeds, but real Django refresh and revocation behavior violates session requirements. Six backend cases failed in isolation. See [the backend handoff](backend-issues-handoff.md) and [validation evidence](frontend-validation-report.md). This is a partial functional audit. No staging host or designated test accounts were identified. Route discovery and browser geometry checks do not establish complete integration coverage.

## Scope and accounting

The clean Tenderr-frontend checkout on feature/frontend matched the lowercase remote at 252042b8897dce959f3cb6f4c156e673931105d4. Work stayed under frontend. The adjacent Tenderr/backend source was read only. See the [inventory](frontend-feature-checklist.md) for 54 pages, three API routes, API exports and feature status.

15 grouped findings comprise two critical, seven high, four medium and two low. Eight frontend groups were addressed, one dependency group remains and six backend cases are open. Counted separately by affected backend behavior, detail and deletion share a cause. Dependency entries, lint diagnostics and rerun failures do not each count as independent defects.

| ID | Severity | Evidence and change |
|---|---|---|
| FE-01 | High | The inbox hid actor labels but exposed raw bodies and arbitrary destinations. The notification proxy and client now replace masked records with a minimal identity, clear previews and constrain links. A proxy canary and browser fixture check this. All comment events remain masked because historical flags can be ambiguous. This sacrifices some public preview detail. |
| FE-02 | Medium | Home always requested page one. It now observes a manual load button, advances numbered pages, ignores obsolete responses, deduplicates IDs and retries the failed page without reloading the site. Overlapping browser pages yielded one copy per ID. |
| FE-03 | Medium | Letter pagination only followed deep links. Inbox browsing now supports older pages, preserves local read flags on repeated IDs, prevents concurrent refresh and labels partial unread totals. Browser overlap case passed. |
| FE-04 | Medium | The feed assumed a single reaction and detail exposed only Love. Django toggles each type independently. Both screens now use the same state transition, including server reconciliation. The feed rolls back on failure. Detail avoids one explicit post reload per successful toggle. Unit tests cover both selections. Live detail remains blocked. |
| FE-05 | High | A successful response missing hub arrays reached filter calls and disrupted the dashboard. The API helper rejects that shape so the existing recovery UI handles it. Auth and rate browser tests using this fixture recovered on rerun. |
| FE-06 | Low | Desktop padding continued animating when shrinking to mobile. Restricted the transition to desktop. The rerun also allowed layout settling so the difference cannot be attributed solely to CSS. See viewport limitations. |
| FE-07 | High | The development lockfile contained vulnerable cross-spawn and minimatch chains. Compatible npm remediation removed critical and moderate entries. |
| FE-08 | Low | Removed unused session state and FAQ index and replaced complex reaction dependencies with explicit booleans. Lint warnings fell from 27 to 23. |
| FE-09 | High | Remaining domutils dependency chain affects email rendering. No compatible automatic remediation was available. Review a maintained renderer and verify templates before upgrading. No exploitability claim is made. |

Backend severity comprises two critical, three high and one medium. These are BE-01 through BE-06.

## Files

- app/(dashboard)/home/page.tsx, app/(dashboard)/letters/page.tsx and app/(dashboard)/settings/active-sessions/page.tsx
- app/api/proxy/[...path]/route.ts, app/help/page.tsx and app/post/[id]/page.tsx
- components/layout/DashboardLayout.tsx and components/posts/PostCard.tsx
- lib/api/communities-v2.ts, lib/api/notifications.ts, lib/api/notification-privacy.ts and lib/reactions.ts
- package-lock.json
- tests/auth-security.test.ts, tests/notifications.mjs, tests/current-contract.py, tests/reactions.test.ts and tests/viewport-audit.mjs
- The four Markdown reports under docs

## Remaining work

Validate deployed authentication, email and provider flows before release. Repeat the failing contracts after Django fixes. Exercise real permissions, stale updates across multiple post surfaces, search concurrency, private profiles, moderation and settings with designated accounts. Verify accessible focus order, clipping and contrast manually. Review the remaining 23 image warnings with actual asset hosts and dimensions. The existing Django notification audit contains historical assertions and needs migration before use as a current acceptance gate.

## Combined pre-commit review

The candidate is suitable for a frontend commit and isolated staging tests once staging configuration is confirmed. Hold production release. A new dependency audit flagged Axios 1.21.1. The reviewed version is 1.23.0. The anonymous response filter now selects contract fields instead of passing through unknown historical identity metadata. Feed pagination stops advancing automatically after a duplicate-only page and keeps manual continuation available. See the validation report for the last run.

All paths below are relative to frontend/. No index changes were made.

### Modified (52)

- `app/(auth)/login/page.tsx`
- `app/(auth)/signup/page.tsx`
- `app/(dashboard)/create-post/page.tsx`
- `app/(dashboard)/home/page.tsx`
- `app/(dashboard)/letters/page.tsx`
- `app/(dashboard)/profile/page.tsx`
- `app/(dashboard)/settings/account-security/page.tsx`
- `app/(dashboard)/settings/active-sessions/page.tsx`
- `app/(dashboard)/settings/change-password/page.tsx`
- `app/(dashboard)/settings/data-storage/page.tsx`
- `app/(dashboard)/settings/edit-profile/page.tsx`
- `app/(dashboard)/settings/page.tsx`
- `app/(dashboard)/settings/privacy/page.tsx`
- `app/api/emails/send/route.test.ts`
- `app/api/emails/send/route.ts`
- `app/api/proxy/[...path]/route.ts`
- `app/category/[slug]/page.tsx`
- `app/globals.css`
- `app/help/community-guidelines/page.tsx`
- `app/help/page.tsx`
- `app/help/privacy-policy/page.tsx`
- `app/help/report-problem/page.tsx`
- `app/help/terms/page.tsx`
- `app/moderator/layout.tsx`
- `app/post/[id]/page.tsx`
- `app/providers.tsx`
- `components/communities/community-card.tsx`
- `components/identity/author-chip.tsx`
- `components/layout/DashboardLayout.tsx`
- `components/layout/ExplorePanel.tsx`
- `components/layout/Header.tsx`
- `components/moderator/queue.tsx`
- `components/moderator/triage.tsx`
- `components/posts/CreatePostModal.tsx`
- `components/posts/PostCard.tsx`
- `emails/digest.tsx`
- `emails/login-alert.tsx`
- `emails/moderation-action.tsx`
- `emails/password-reset.tsx`
- `emails/shared/email-layout.tsx`
- `emails/verify-email.tsx`
- `emails/welcome.tsx`
- `lib/api/accounts.ts`
- `lib/api/communities-v2.ts`
- `lib/api/moderation.ts`
- `lib/api/notifications.ts`
- `lib/api/posts.ts`
- `lib/api/types.ts`
- `package-lock.json`
- `package.json`
- `tests/auth-security.test.ts`
- `tests/notifications.mjs`

### New (19)

- `components/AccountRecords.tsx`
- `docs/backend-issues-handoff.md`
- `docs/frontend-comprehensive-audit.md`
- `docs/frontend-feature-checklist.md`
- `docs/frontend-phase-2.md`
- `docs/frontend-validation-report.md`
- `emails/shared/render.ts`
- `hooks/useDialogFocus.ts`
- `lib/api/content-privacy.ts`
- `lib/api/notification-privacy.ts`
- `lib/reactions.ts`
- `scripts/email-preview.tsx`
- `tests/current-contract.py`
- `tests/email-production.mjs`
- `tests/email-upstream.cjs`
- `tests/phase-two.mjs`
- `tests/reactions.test.ts`
- `tests/settings_contract.py`
- `tests/viewport-audit.mjs`
