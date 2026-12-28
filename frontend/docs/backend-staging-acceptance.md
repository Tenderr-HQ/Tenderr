# Backend staging acceptance

**Frontend not accepted for production.** 28 December 2026. Keep deployment on hold. Live staging was unreachable, and the isolated backend failed security, privacy and content-removal checks.

## Evidence and environment

Fetched feature/frontend, staging and feature/backend. The clean frontend branch was already synchronized at 6c9448a. No merge or remote write was performed. The remote staging source was b3035b22a2969086f1f50dc80c0ed6e642052230. The reported abc123def456 did not resolve locally. Neither value establishes the deployed revision.

The ignored .env.development.local sets DJANGO_API_URL to https://tenderr-staging.onrender.com/api/ and FRONTEND_URL to http://localhost:3000. Production configuration is unchanged.

**Live staging.** Anonymous GETs to https://tenderr-staging.onrender.com at /, /api/, /api/accounts/me/, /api/accounts/profile/ornder-fixture-no-user/ and /api/posts/?tab=for_you all returned plain HTTP 404 with x-render-routing set to no-server. A repeat feed probe did too. These were routing failures. No authenticated Django response or revision was observed. No authorized synthetic staging credentials were available and no live writes were attempted.

**Isolated Django.** Ran the fetched staging apps with an in-memory migrated SQLite database, disposable users, DRF page size 20, JWT authentication, 30-minute access lifetime, rotation and blacklisting enabled. The harness uses relaxed test throttles, a local mail backend and a stand-in SQLite similarity function. Search checks assess inclusion, not production ranking. Diagnostic runs report HTTP failures even when the script exits successfully. They do not establish PostgreSQL, Render, worker or email behavior.

**Controlled frontend.** Local production Next.js and Chrome, using controlled browser responses or a mocked Django transport. The auth suite used an HTTPS fixture origin mapped to local Next. All network counts below are fixture counts.

## Backend verification matrix

All live BE checks remain blocked. The isolated-only classification describes the evidence available for each issue and does not imply resolution.

| Issue | Classification | Observation |
| --- | --- | --- |
| BE-01 rotation and replay | Verified only in isolated testing | First refresh returned 500 on old_refresh.user after blacklisting. Replay returned 401. Zero of five rotations completed. |
| BE-02 password reset | Verified only in isolated testing | Reset returned 200. Old access worked, refresh passed token validation then failed rotation. |
| BE-03 deactivation | Verified only in isolated testing | 200 followed by 401 for access and refresh. The inactive account check denied renewal. |
| BE-04 detail | Verified only in isolated testing | Authenticated GET returned 200 before deletion and 404 afterwards. |
| BE-05 owner deletion | Verified only in isolated testing | Non-owner 403, owner 204, soft deletion persisted. Explore and search still exposed the deleted ID. |
| BE-06 companion cancellation | Verified only in isolated testing | 404. The general action route precedes cancel. |
| BE-07 verified report | Verified only in isolated testing | 500. The report handler expects two path arguments missing from its route. |
| BE-08 sessions | Verified only in isolated testing | Fresh migrations, populated record and list succeeded. Revocation does not invalidate its credentials. |
| BE-09 export | Verified only in isolated testing | 500 on undefined shared_task. No archive delivery verified. |
| BE-10 | Not tested | No canonical definition found in the handoff or fetched staging source. Profile history results are recorded below without assigning an issue number. |
| BE-11 soft-deleted visibility | Verified only in isolated testing | Feed, Saved and profile excluded the post. Discovery still leaked it. Scope inferred from the staging profile view's BE-11 reference. |
| BE-12 private profiles | Verified only in isolated testing | Private 403 versus missing 404. Populated relationship lists returned 500. |
| BE-13 insertion | Verified only in isolated testing | A new page-one post repeated the previous boundary ID on page two. |
| BE-14 removal and expiry | Verified only in isolated testing | Removing a page-one row or moving it outside 48 hours skipped the former first page-two ID. |
| BE-15 blocking | Verified only in isolated testing | The viewer's own approved post was also excluded. |

## Profile, relationships and content

- Public profile posts now use GET /api/accounts/profile/{username}/posts/?page=N. The web page verifies the profile first. The proxy rechecks public visibility before each list request, validates the configured Django origin, path and next page number and filters anonymous, mismatched, flagged, removed or restricted rows. The browser appends in server order, cancels obsolete requests and retains manual pagination and retries. No general feed or post detail fallback remains.
- Two isolated pages returned 23 distinct older posts newest first. A separate 30-day fixture preserved the viewer's saved and reaction state and excluded anonymous, pending, flagged and removed posts. Private non-owners and blocked viewers got empty lists. The owner retained access. The direct private profile returned 403 for verified strangers, Companions and Stand With viewers and 401 for guests. The web proxy normalizes authenticated 403 and 404 denials to the same unavailable screen.
- The browser profile scenario made four list reads across an empty account, failed first page, retry and second page, with zero detail lookups or feed scans. Private cases made zero post reads. Browser checks covered stale navigation, privacy changes, focus and restored tabs. The proxy adds a constant profile check per page independent of row count.
- Public biography typing permits null. Existing relationship masking remains. All four populated Django lists at accounts/me/companions/, accounts/me/companions/pending/, accounts/me/stand-with/ and accounts/blocks/ failed because RelationshipUserSerializer lacks get_avatar_url. The dedicated private and settings scripts failed on these reads. The null biography guarantee and end-to-end unblocking remain unverified.
- Confirmed post deletion records the ID in account-scoped memory so cached cards and discovery results can hide it. Saved no longer sends a second DELETE. The Django mine list includes removed posts without is_removed or status. Unknown records are labeled as history with engagement unavailable. Explicit removals show a placeholder. There is no restore action. A reload or different viewer can still receive deleted content from broken discovery endpoints.
- Ordinary DELETE /api/posts/comments/{id}/ returned 204 for a reply author, staff and the post owner. Parent deletion removed the remaining reply. A disallowed attempt returned 500 on permissions.PermissionDenied. The UI uses explicit permission or ownership when present, post ownership, staff status and a visible public handle. Anonymous identity is never resolved. The current serializer omits is_mine and can_delete, so anonymous authors who lack another permission cannot reliably see their own delete control.
- Community author deletion uses the registered DELETE /api/communities/posts/comments/{id}/delete/ with can_remove. Existing moderator removal with a reason stays separate. The announced suffix-free route returned 404 and the registered route returned 500 for both levels because the view expects pk instead of comment_id. Cascade and role enforcement remain blocked on Django. Controlled browser success does not resolve this failure.

## Authentication and sessions

GET /api/accounts/me/sessions/ drives history. DELETE /api/accounts/me/sessions/{id}/ returned 404 across accounts and 204 to the owner. The row gained ended_at while is_active stayed true. The UI prioritizes ended_at, reloads the list once and only identifies a current device when is_current is explicitly true. The staging serializer supplies no such field. The controlled current-device fixture invoked ordinary logout after 204.

POST /api/auth/logout-all/ uses the existing trusted-origin auth route, authenticated renewal, bounded response handling and HttpOnly cookie clearing after confirmed success. It sends no installation identity. The same session-change path clears viewer state, feed sessions, account-specific state and signals other tabs. The browser checks verified cookie removal, a second tab and history navigation. The dialog warns that remote tokens may remain usable.

| Isolated action | Old access immediately afterwards | Existing refresh |
| --- | --- | --- |
| Revoke one record | 200 | Accepted by Simple JWT, then rotation 500 |
| Logout-all | 200 | Both tokens accepted by validation, then rotation 500 |
| Password reset | 200 | Accepted by validation, then rotation 500 |
| Deactivate | 401 | Refresh endpoint 401 |
| Single-device logout | Not separately measured | Selected token 401. Sibling passed validation, then rotation 500. |

The measured issued access lifetime was 1,800 seconds. Remaining access can last up to the token's remaining lifetime. Full expiry was not timed. Refresh acceptance before rotation is a revocation defect, even though the broken exchange prevented issuance of a replacement. No successful unauthorized session was observed. Concurrent request coordination passed in the controlled proxy tests. Backend concurrent rotation safety remains unverified.

No supported browser PushManager or service worker registration was found. Browser subscriptions and server delivery require a separate contract. No Expo tokens, new dependencies or installation_id were added.

## Validation

- Production build, tsc --noEmit, ESLint, git diff --check and 48 automated TypeScript tests passed. Both full npm audit and production-only npm audit reported zero vulnerabilities.
- Chrome acceptance checks passed for parent and reply deletion in cards and detail, cancellation, focus restoration, double activation, 403, 404, 429 and server failure recovery, community author actions, current and remote session handling and logout-all. Community moderation, Unity Badge, notification privacy, overlay interactions, deletion failure handling and responsive PostCard suites passed.
- Public profile, PostCard and session dialog checks covered light and dark at 320, 360, 375, 390, 414, 430, 768, 1024 and 1440 pixels. PostCard reported zero overflow. The deletion suite covered Home, My Posts, Saved, owner profile, category, detail, Explore and community. Overlay checks included Post Information, Report Post and Send Letter at 390 and 1280. These are targeted checks, not all workflows at every viewport.
- Controlled authentication passed at 375 and 1280 including secure cookie scope, restoration, account switching, single logout, logout-all and post-deactivation API denial. Deactivation was exercised through the proxy because no dedicated frontend control was found. Password reset form validation and success passed in the toast suite. The verification suite passed registration, resend cooldown, cross-device confirmation, polling, OAuth and account switching after a sequential rerun resolved a fixture port collision. Rate tests covered 429 cooldown across reload and tabs, network and 503 recovery, and session expiry.
- The feed suite read the seed through the real proxy and used three browser reads for three pages, with no extra page-one request. It covered double activation, scroll, auth replay, retry, missing or invalid header, duplicate detection, tabs, history and session clearing. Isolated Django yielded 45 distinct eligible IDs across three unchanged pages. Latest, Most Discussed and Recommended checks passed. Mutation failures remain open.
- Reproduce isolated checks with a staging apps export and its dependencies on PYTHONPATH, then run python -B tests/current-contract.py separately with --acceptance, --profile, --private, --settings and --feed. Use a disposable environment without real service credentials. Run npm run build before tests/*.mjs browser suites. The auth browser modes share ports and should run sequentially.

## Release requirements

Restore the staging host, identify the deployed build and provide authorized synthetic accounts. Resolve token rotation and revocation, deleted discovery results, privacy denial parity, populated relationship reads, community deletion, report and export failures. Retest those fixes plus seeded pagination under mutation, anonymous comment ownership and device identification on the deployed service before release.

## Files changed
- app/(dashboard)/my-posts/page.tsx
- app/(dashboard)/profile/page.tsx
- app/(dashboard)/saved/page.tsx
- app/(dashboard)/settings/account-security/page.tsx
- app/(dashboard)/settings/active-sessions/page.tsx
- app/api/auth/[...action]/route.ts
- app/api/proxy/[...path]/route.ts
- app/post/[id]/page.tsx
- app/user/[username]/page.tsx
- components/AccountRecords.tsx
- components/communities/v2/post-detail.tsx
- components/ConfirmMutation.tsx
- components/layout/ExplorePanel.tsx
- components/posts/DeleteComment.tsx
- components/posts/PostCard.tsx
- components/posts/PostHistory.tsx
- components/profile/PublicProfilePosts.tsx
- docs/backend-issues-handoff.md
- docs/backend-staging-acceptance.md
- lib/api/auth.ts
- lib/api/communities-v2.ts
- lib/api/content-privacy.ts
- lib/api/posts.ts
- lib/api/profile-privacy.ts
- lib/api/removed-posts.ts
- lib/api/session-client.ts
- lib/api/types.ts
- tests/acceptance_contract.py
- tests/acceptance-browser.mjs
- tests/auth-browser.mjs
- tests/auth-security.test.ts
- tests/auth-upstream.cjs
- tests/current-contract.py
- tests/private_profile_contract.py
- tests/profile_contract.py
- tests/public-profile.mjs
- tests/stand-with.mjs
