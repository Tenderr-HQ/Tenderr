# Frontend validation report

## Environment and boundaries

Windows, Node v24.14.1, npm 11.11.0. Commands ran from Tenderr-frontend/frontend. git status -sb, git rev-parse HEAD and git ls-remote origin refs/heads/feature/frontend confirmed a clean matching lowercase branch before changes. No fetch, merge, deployment or remote mutation. git diff --stat, git diff --check, git status --short -uall and git -C ../../Tenderr status --short -- backend mobile checked scope. No backend or mobile changes. Git printed Windows line-ending notices.

## Build and tests

| Command | Observed result |
|---|---|
| node_modules/.bin/tsc.cmd --noEmit | Exit 0 |
| npm.cmd run lint | Exit 0, 23 image warnings, down from 27. No rule suppression added. |
| node_modules/.bin/eslint.cmd tests/viewport-audit.mjs | Exit 0 after adding the focused rerun option |
| npm.cmd run build | Passed, 57/57 static generation steps, final compilation 4.9 s. An early attempt before npm finished failed because next was unavailable. |
| node_modules/.bin/tsx.cmd --test tests/*.test.ts app/api/emails/send/route.test.ts | 40 passed, zero failures or skips. Includes auth proxy, notification privacy, reactions, rate limits, timestamps, toast errors and email route. |
| npm.cmd run test:auth-browser | Passed 375 and 1280 after initial account menu timeout. Cookies, protected navigation, restoration, logout across tabs and switching. |
| npm.cmd run test:verification | Passed registration, pending state, cooldown, expired token, other-device link, focus, OAuth fixture and switching. |
| npm.cmd run test:rate-browser | Passed after initial saved navigation timeout. 429 recovery across reload and tabs, scheduled checks, backoff and expiry. |
| node tests/notifications.mjs | Passed list, read/delete rollback, overlapping pages, masked actors, badge, polling, visibility, preferences and navigation |
| node tests/stand-with.mjs and npm.cmd run test:stand-with | Passed both runs including responsive menus, relationship updates, rollback, privacy and account isolation |
| node tests/communities.mjs | Passed mocked membership, articles, XSS fixtures, comments, discussion controls, moderation, roles, analytics and timestamps |
| node tests/toasts.mjs | First run timed out finding French during a rebuild. Rerun passed both themes, feedback, authentication, profile and publishing. |

These Chrome suites run local production Next.js with intercepted requests or a mocked Django upstream. No real provider, SMTP, storage or staging service was exercised. Some suites ran before the last build. The final build was used for auth, rate, Stand With, toast and geometry reruns.

## Geometry

node tests/viewport-audit.mjs requested 54 page paths at 320, 360, 375, 390, 414, 768, 1024, 1280 and 1440 pixels, switching the root theme between light and dark. Heights were 810 and 540 for desktop. The initial run found many transient overflows after desktop resizing. After limiting the padding transition and allowing 380 ms at 320, one of 972 checks failed, /create-post in light mode by 2 px. The run also passed feed and letter pagination and duplicate checks. A follow-up node tests/viewport-audit.mjs /create-post recorded 104 px during transition, then zero failures across 18 settled measurements with a 600 ms recheck. The entire sweep was not repeated with this recheck. Transient overflow remains a limitation.

The community posts alias, five moderator pages, root and own public profile redirected in the second sweep. Missing data used 404 fixtures. Scroll width and page exceptions cannot establish visual quality, clipping, touch usability, focus, theme persistence or full role coverage.

## Isolated backend

Python used installed Django and disposable dependencies under frontend. The original python -B tests/notification-audit.py first lacked DRF and PostgreSQL adapters. Once installed, its obsolete zero-notification assertion failed on an actual reaction event. A separate current contract suite uses the adjacent source with SQLite and synthetic accounts. Reproduction commands for this checkout follow.

~~~powershell
python -m pip install --target node_modules/.audit-python --quiet --no-deps djangorestframework==3.18.3 djangorestframework_simplejwt==5.5.1 PyJWT cloudinary django-cloudinary-storage psycopg2-binary google-auth pyasn1 pyasn1-modules rsa cachetools cryptography cffi pycparser
python -m pip install --target node_modules/.audit-python --quiet requests
$env:PYTHONPATH="$(Resolve-Path ../../Tenderr/backend);$PWD/node_modules/.audit-python"
python -B tests/current-contract.py
~~~

The final command fails six expectations. See [BE-01 through BE-06](backend-issues-handoff.md). Successful assertions cover anonymous comments and replies on creation and reads, anonymous letter sender, duplicate letter 409 and masked notifications. The test uses real SimpleJWT rotation but simplified settings and forced principals for application calls. This is not a full deployed Django stack.

## Dependencies and request measurements

npm.cmd audit --fetch-retries=0 --json initially found 14 entries including one critical, six high and seven moderate. npm.cmd audit --omit=dev --fetch-retries=0 --fetch-timeout=8000 --json found five high. npm.cmd audit fix --ignore-scripts --no-fund --fetch-retries=1 --fetch-timeout=20000 updated compatible lockfile entries. No force option. npm.cmd audit --include=dev --json --fetch-retries=0 and npm.cmd audit --omit=dev --json --fetch-retries=0 still reported six and five high respectively. Production paths involve domutils, htmlparser2, html-to-text, @react-email/render and @react-email/components. Development adds react-email. Review replacements before release. The counts include dependent packages.

The mocked 100-post case used two relationship list pages and zero per-user profile lookups. Five navigations added zero browser viewer calls, five upstream viewer checks, five total browser API calls and ten upstream calls. Four verified mutations produced four upstream calls. Five focus events produced no additional calls. Scheduled checks had a one-to-one browser/upstream ratio in the 4 and 120 cases. These are observations without a matched baseline. Post detail previously reloaded after reaction success and now updates state directly. No live latency improvement was measured.

## Acceptance gaps

No staging URL and designated accounts were identified in the available project configuration or documentation. No production requests were used for testing. Outstanding work includes real email delivery and OAuth, cross-role permissions, complete endpoint and payload parity, user-specific privacy across historical data, full settings lifecycle, uploads, long-running pagination, keyboard and screen-reader tests, visual contrast and live service performance. Resolve the backend blockers and dependency findings before release acceptance.

## Phase 2 validation

This section supersedes the earlier Phase 1 dependency and lint results. See [Phase 2 remediation](frontend-phase-2.md) for dependency paths, advisory IDs, behavior changes, staging configuration and limitations.

| Command | Evidence |
|---|---|
| npm.cmd ls domutils --all and npm.cmd ls @react-email/render domutils --all | Inspected the two original paths and Resend optional peer |
| npm.cmd view @react-email/render@latest version dependencies --json, npm.cmd view html-to-text@latest version dependencies --json and npm.cmd view domutils@latest version | Verified ranges and release candidates |
| npm.cmd install --ignore-scripts --no-audit --no-fund --fetch-retries=1 | Updated lockfile from explicit package changes. No force flags or security overrides |
| npm.cmd audit --omit=dev --fetch-retries=0 and npm.cmd audit --fetch-retries=0 | Both zero reported vulnerabilities |
| npm.cmd run test:email and node_modules/.bin/tsx.cmd --test tests/*.test.ts app/api/emails/send/route.test.ts | Final suite 42 passed, zero failed. Includes unauthorized sender, provider error redaction, links, logo and anonymous response canaries |
| node --import tsx scripts/email-preview.tsx | Local index and all six template paths returned 200 with branding. Started and stopped by a fixture harness |
| node tests/email-production.mjs | All six templates passed with production Next and an intercepted Resend transport. No real messages sent |
| npm.cmd run build, npm.cmd run lint and node_modules/.bin/tsc.cmd --noEmit | Production build passed, 57/57 generation steps. Lint and type check exited zero, no lint warnings. Early preview JSX key errors were fixed |
| npm.cmd run test:auth-browser, npm.cmd run test:rate-browser, npm.cmd run test:notifications, npm.cmd run test:communities, npm.cmd run test:stand-with, npm.cmd run test:toasts, npm.cmd run test:verification | Passed on local Phase 2 builds. Verification was separately restarted after an interrupted batch. Mocks cover account switching, 429 recovery, polling, rollback, community roles, badges, toasts and verification |
| node tests/viewport-audit.mjs | 972 measurements across 54 paths and nine widths, both themes. No initial or persistent overflow reported. Includes overlap checks for feed and letters. Some paths returned redirects or error fixtures |
| node tests/phase-two.mjs | Passed. Account email, session history, unblocking, preferences, export, deletion confirmation and cancellation, category search and sorting, anonymous card, 1280x850 expanded sidebar, 1024x400 collapsed scrolling, modal Tab/Escape and focus restoration, non-staff redirect, staff queues, removal reason, dismissal, pending viewer gate. Two reads for the initial staff queue with no duplicate sidebar reads |
| python -B tests/current-contract.py | Six failed expectations BE-01 to BE-06. Anonymous response and duplicate letter checks passed |
| python -B tests/current-contract.py --settings | With the PYTHONPATH above, five preference PATCH/GET round trips passed. Block, list, unblock, export request, scheduling and cancellation ran. Ordinary and pending queue denials and staff/admin reads and decisions matched expectations. Report creation failed with HTTP 500. Separate session insert and export limitations are in the handoff |

The automated accessibility run used $env:AUDIT_AXE="1" followed by node tests/viewport-audit.mjs. It scans one default Chrome state per path with axe-core WCAG 2 A/AA, 2.1 AA and 2.2 AA tags. The tool logs findings separately from geometry failures. The second full scan recorded only a contrast issue on the login recovery link, also reached from root. Targeted reruns covered login, signup, career category, create post and support. Browser automation exercised keyboard controls. No screen reader, physical device or independent manual visual review was performed. The tests do not establish WCAG conformance. The full browser suites were run before the final isolated login contrast change.
After correcting the recovery link cascade, the production build passed again. With AUDIT_AXE enabled, node tests/viewport-audit.mjs /login / returned empty violation lists for both paths.

## Combined pre-commit validation

Run inside Tenderr-frontend/frontend on feature/frontend. The earlier tables describe intermediate results.

- npm.cmd install axios@^1.23.0 --ignore-scripts --no-audit --no-fund --fetch-retries=1 updated the dependency after the current audit reported one moderate Axios advisory. npm.cmd ci --dry-run --ignore-scripts --no-audit --no-fund and npm.cmd ls --depth=0 exited zero. The dry run checks lock alignment, not a clean reinstall. The existing local installation listed extraneous optional WASM packages @emnapi/runtime and @img/sharp-wasm32. They are outside the commit candidate.
- npm.cmd audit --omit=dev and npm.cmd audit --include=dev each reported zero vulnerabilities after the update.
- node_modules/.bin/tsc.cmd --noEmit, npm.cmd run lint and npm.cmd run build passed. No lint diagnostics. Production generated 57/57 steps.
- node_modules/.bin/tsx.cmd --test tests/*.test.ts app/api/emails/send/route.test.ts passed 43 tests with no failures or skips. The expanded historical anonymity test failed before remediation and passed afterward.
- node tests/email-production.mjs, node tests/phase-two.mjs and node tests/viewport-audit.mjs passed. All six intercepted email sends and 972 geometry checks passed. Redirects and mocked unavailable states remain part of that count.
- npm.cmd run test:auth-browser, test:verification, test:rate-browser, test:notifications, test:stand-with, test:communities and test:toasts each exited zero using their existing local fixtures.
- git diff --check and git add --dry-run -- . checked whitespace and candidate scope. The 52 tracked modifications and 19 new files are listed in the comprehensive audit. No environment file, build output, cache, screenshot or test log is in that inventory. Fixture credentials are synthetic. No staging, production or adjacent Django access was used for the final run.
