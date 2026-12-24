# Public profile posts investigation

## Outcome

The issue spans both applications. The previous page asked for page 1 of Latest, matched usernames locally and treated zero matches as proof of no history. Latest has a seven-day cutoff. The profile response contains user information only. Django provides no supported author query on the feed. A complete, safe history remains blocked.

## Local Django reproduction

Run Python with -B, the Django source root and installed dependencies on PYTHONPATH, and tests/current-contract.py --profile. The harness uses an in-memory SQLite database, DRF force authentication, the actual Django application URL configurations and a page size of 20. It creates verified river and forest users without a relationship. No live service or account is used. The harness asserts the current defects so it must be updated when they are corrected.

| Request as river | Expected | Observed |
| --- | --- | --- |
| GET /api/accounts/profile/forest/ | Viewer-aware profile | 200, username, ID, visibility and relationship fields, no post list. Private profile returned 403. |
| GET /api/accounts/profile/forest/posts/?page=1 | 200 with count, next, previous and results containing eligible PostSerializer rows, newest first | 404 text/html. No route or response contract exists. The path takes a username in the proposed design. Page is a proposed one-based query parameter. |
| GET /api/posts/?tab=latest&page=1 | Recent visible posts | 200. The 30-day-old post was missing. |
| GET /api/posts/?tab=for_you&page=1 and page=2 | Approved visible posts | 200. Page two included the older post. An approved soft-deleted row appeared without any deletion flag. Anonymous identity was masked. Pending and status-removed rows were absent. Both block directions excluded named matches. |
| GET /api/posts/{id}/ for an approved post UUID | 200 with a single visible post, 404 for removed or inaccessible content | 500 on the approved post. PostDetailView.get_queryset references undefined models.Q. |

## Backend handoff

- backend/apps/accounts/urls.py and apps/accounts/views.py register PublicProfileView only for the profile itself. Add the documented posts route and resolve the active account by username. Enforce authentication, verification, privacy, both block directions and viewer authorization before counting or paginating. No support or companion relationship should be required for public content.
- Restrict the queryset by account ID, approved status, is_removed=False and is_anonymous=False. Exclude drafts, archived and restricted material where applicable. Return public author information, counts and viewer reaction/save state. Use deterministic descending creation time and ID ordering with stable pagination.
- backend/apps/posts/managers.py approved() checks status alone. In apps/posts/views.py perform_destroy sets is_removed without changing status. Fix the shared public queryset. PostSerializer in apps/posts/serializers.py omits is_removed, so clients cannot safely infer deletion from feed rows.
- Fix the missing Django models import in PostDetailView and enforce viewer visibility on detail retrieval. Confirm with real list, deletion, detail and blocked-viewer tests.

## Frontend scope and limitations

The existing Next proxy forwards authenticated requests and masks anonymous records. The profile now uses the returned canonical username, resets state on navigation and cancels pending requests. Private, blocked and unavailable profiles do not start post loading. The shared PostCard and mapper preserve timestamps, relationship indicators, actions and counts.

The temporary loader requests one For You page at a time. Only explicit public username matches qualify for a detail check. Only confirmed public detail responses render. A missing detail is skipped and server errors expose retry. A failed detail can prevent the whole page from rendering. The reproduced Django 500 therefore blocks even eligible posts. This deliberately prevents rendering soft-deleted feed rows. The feed itself still sends these rows to the browser, which needs a backend fix.

Each matching ID costs an extra read. Sparse results need manual paging, feed changes can shift page boundaries, and deduplication cannot recover skipped rows. Replace loadPage in components/profile/PublicProfilePosts.tsx with the verified profile list after backend delivery. Do not ship this interim approach as complete history.

## Validation

The isolated Django reproduction passed, confirming the defects above. Browser tests use intercepted API fixtures against a local production build. They cover missing and private access, both block flags, no results, anonymous, draft, archived and restricted fixtures, removed detail, retry, overlap, ordering, counts, links, verified badge, Save, Love, Me Too and switching via search during a pending request. Layout checks use 375 and 1440 pixels in light and dark themes. The existing relationship suite covers Unity Badges. Live staging acceptance and successful Django-backed history remain outstanding.
