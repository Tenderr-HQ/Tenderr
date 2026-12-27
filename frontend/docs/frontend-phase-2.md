# Ornder Phase 2 remediation

## Dependency disposition

Both npm audit --omit=dev and npm audit returned zero after remediation. The six previous high entries were six package names reached through two chains. They did not represent six independent vulnerable implementations. The six advisories apply directly to domutils 3.2.2 and transitively to every ancestor listed below.

| Scope | Complete installed paths before Phase 2 |
|---|---|
| Production | @react-email/components 1.0.12 > @react-email/render 2.0.6 > html-to-text 9.0.5 > htmlparser2 8.0.2 > domutils 3.2.2 |
| Development | react-email 6.11.18 > @react-email/render 2.3.2 > html-to-text 10.0.1 > htmlparser2 10.1.0 > domutils 3.2.2 |

Resend 6.43.1 declares the renderer as an optional peer. Removing only the component barrel left the peer installed from the preview CLI, so a second production audit still showed four high entries. The final dependency tree avoids both renderer paths.

| Advisory | Affected operation | Exposure in Ornder before removal |
|---|---|---|
| [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) | removeSubsets CPU usage | No direct calls identified |
| [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w) | find and findAll traversal | Transitive conversion library, no user HTML input |
| [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762) | Text extraction recursion | Only fixed template structures |
| [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) | Recursive element lookup | No exposed arbitrary document parser identified |
| [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) | Node position comparison | No direct calls identified |
| [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) | Feed parsing | No RSS or Atom input in the email integration |

The installed advisory data covered versions through 4.0.2. Registry version 4.1.2 was outside these ranges but outside the installed parents' 3.x ranges too. The latest queried renderer 2.3.2 and html-to-text 10.0.1 still led to the affected tree. No forced fix or override was used. The original exposure appeared limited because authenticated JSON was capped at 16 KiB, props were validated, templates had fixed markup and the send path requested HTML. This was source analysis, not a demonstration of exploitability.

The six TSX templates retain their existing individual React Email primitives at the original versions. React DOM static prerender now produces the HTML passed to Resend. npm run email:dev starts a loopback-only preview index on port 3001 using the six templates' preview props. This replaces the previous CLI and its UI. The custom preview does not reproduce the CLI's editor, device simulation or test-send tools. Refresh after edits. No real delivery was attempted. Individual legacy primitives should be monitored for maintenance and compatibility.

## Implementation

- Replaced 23 raw image usages that triggered warnings with Next Image. Existing API URLs and blob previews are unoptimized to preserve exact sources, avoid broad remote host permissions and retain Cloudinary transformations. Local avatars and branding use Next optimization. CSS sizing and object fit are retained. Six pre-existing native image exceptions in community and layout components remain for external API media, including unknown intrinsic sizes. No new rule suppressions.
- The Create Post tooltip previously switched its transform and containing position at a breakpoint while transitioning all properties. Anchoring the mobile tooltip to the heading with a bounded width and transitioning color alone removed the observed resize overflow. The desktop padding transition remains desktop-only.
- Added keyboard navigation and focus return for post listboxes, accessible switch and input names, modal keyboard containment and restoration, escape handling, scrollable short dialogs, stronger focus indicators, larger password visibility controls and text contrast fixes. No screen reader or manual WCAG certification was performed.
- Added real recorded sessions, current email, blocked account paging and confirmed unblocking. Removed fake sign-ins, local email edits and nonfunctional password submission. Password recovery uses the existing reset route. Deletion requires the actual username. Export, deletion scheduling and cancellation use mutation timestamps instead of issuing a second GET that could misreport a successful write as failed.
- Replaced category sample data with backend-filtered latest and most-discussed pages. Search and reaction sorting apply to loaded pages. Unsupported categories show unavailable. The problem form no longer logs or discards private reports. It opens an email draft addressed to the backend support address. The user must send it through their email app.
- Anonymous response filtering now covers nested post, reply, community, discussion, saved, search and letter records. Identity flags and anonymous author objects take precedence over conflicting profile data. The filter does not infer authors or remove names deliberately written into content. It buffers JSON on covered routes, which has a memory cost for large responses. Unflagged historical records without any anonymity signal cannot be classified reliably.
- Added feed cancellation, request cleanup and moderator queue count sharing. UI scopes mirror staff and verification gates. Backend permissions remain authoritative.

## Staging gate

Only .env.example was present. No authorized staging host, test identity or live provider was supplied. Keep FRONTEND_URL set to the exact staging HTTPS origin and DJANGO_API_URL to the approved staging service. Confirm they belong to the same test environment before sending writes. Verify JWT_ACCESS_COOKIE and JWT_REFRESH_COOKIE naming isolation, Secure and HttpOnly flags, access path / with SameSite Lax and refresh path /api/ with SameSite Strict. Confirm foreign-origin mutations fail. Configure EMAIL_SERVICE_SECRET, RESEND_API_KEY and RESEND_FROM_EMAIL server-side only. Match the Google application origin to NEXT_PUBLIC_GOOGLE_CLIENT_ID. Verify the actual provider configuration before enabling OAuth. Apple provider callbacks, live OAuth and real mail delivery were not exercised.

Hold release for the session, post, cancellation and report blockers. Retest live delivery, actual asset rendering, device accessibility, privileged data and historical privacy with approved staging fixtures.

## Pre-commit follow-up

A fresh npm audit reported moderate GHSA-26pv-57r2-4g6r on Axios 1.21.1. The frontend uses /api/proxy as the base. Updated the dependency and lockfile to 1.23.0 and reran both dependency audits, unit tests and browser suites. No findings remained in either audit.

Anonymous records now retain only explicitly supported content and permission fields. Reaction summaries and letter previews are projected separately. The expanded fixture demonstrated that the previous field list retained unknown metadata and nested identity fields. The new regression passes. A record without anonymity flags or a masked identity still depends on Django classification. The renderer regression also checks that markup in digest text is escaped and invalid destinations never reach the mocked provider.
