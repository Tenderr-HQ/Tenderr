# For You feed integration

## Verification scope

On 2026-12-28 the remote staging ref matched local origin/staging at fdea8d0cc7a09bbe9ec9cb306bd0a65815fee90c. I inspected backend/apps/posts/{views,managers,constants}.py there and ran the staging Django apps in isolation with in-memory SQLite and DRF page size 20. The separate feature/backend ref lacked this contract. No live staging URL or test account was configured. Deployment, PostgreSQL, real cookies and ingress header handling remain unverified.

## Django contract and results

GET /api/posts/?tab=for_you returned the normal count, next, previous and results fields and an X-Feed-Seed UUIDv4. Supplying that seed repeated the order without a response seed. A fresh request changed the order. The query filters public, visible rows by category and intent before ordering eligible rows by a hash of ID and seed. The cutoff is inclusive at 48 hours. Django accepts nonblank seed strings and generates a UUID for blank input. There is no documented seed expiry or special rejection status.

The isolated test matched 45 expected IDs over pages of 20, 20 and 5, without overlap. Pending, soft-deleted, blocked-author and 49-hour-old posts were absent. Latest included the 49-hour row in descending timestamp order and excluded a 169-hour row. Most Discussed ranked the commented post first and retained the oldest row. Recommended ranked the commented post first and excluded that row outside seven days.

## Backend issues

- Page numbers index a changing result set. With a fixed seed, inserting a row that sorted into page one repeated its former last ID on page two. Soft-deleting a page-one row or moving it from inside to outside the 48-hour cutoff skipped the original first ID of page two. The fixture simulates expiry by changing created_at. A server-side snapshot or cursor with a stable ordering boundary could address this. The UI cannot recover skipped rows.
- The block query adds both parties to its exclusion set. A viewer who blocked another user also lost their own approved post from the visible queryset.
- The unchanged public-profile fallback independently scans For You. It inherits the shorter window and its own unseeded requests can overlap. It never receives the Home seed. Complete profile history still needs an author-scoped endpoint.

## Frontend changes

- lib/api/posts.ts retains filters, page, tab and AbortSignal. It omits page and seed for the first explicit For You page, exposes feedSeed alongside the page, validates generated UUIDv4 values and preserves a supplied continuation seed. Other tabs never receive it.
- app/api/proxy/[...path]/route.ts forwards only the additional X-Feed-Seed header for successful For You GETs. It validates next against the configured Django origin, posts path and following page. The client constructs its own same-origin requests and never follows the returned URL. Existing session replay, private headers, masking and rate handling remain in place.
- app/(dashboard)/home/page.tsx scopes the seed ref, page state and cards to a keyed feed. Refresh feed, reselecting For You, tab changes and history navigation retire the session. Activity cleanup resets hidden Home routes. Persisted browser restores reload the document. Account change and expiry events unmount the feed. No seed is written to persistent storage or navigation URLs.
- Effect cleanup aborts obsolete reads. The aborted check precedes state writes. The observer and button select the same next page and the observer disconnects on intersection. Seed capture does not retrigger the effect. Failure leaves a retry for the current page and refresh can abandon it. A missing or invalid first header with more pages keeps the cards visible and offers refresh only. This indicates a Django or proxy contract failure.
- Existing insertion-order ID protection remains. An all-duplicate continuation stops automatic scrolling. No client sorting, age filtering, timestamp or PostCard changes were made.
- tests/current-contract.py and tests/feed_contract.py exercise isolated Django. tests/feed-browser.mjs and tests/feed-upstream.cjs exercise Chrome against a production Next server with a fake Django transport and controlled browser failures. tests/delete-modal.mjs now supplies the header and invokes manual pagination without scrolling the observer into view first.

## Validation and measurements

| Check | Result |
| --- | --- |
| npm run build, tsc --noEmit, npm run lint | Passed. Initial lint scanned vendored Cloudinary JavaScript in temporary Python dependencies. Moved the fixture environment under ignored node_modules and reran. |
| tsx --test tests/*.test.ts app/api/emails/send/route.test.ts | 46 passed, zero failures |
| python -B tests/current-contract.py --feed | Stable dataset checks passed. Mutation and block findings above reproduced. The diagnostic test explicitly asserts the current mutation failures. |
| node tests/feed-browser.mjs | Passed. Browser read the allowed header, unrelated header absent, foreign next rejected with 502. |
| node tests/auth-browser.mjs and --measure | Passed at 375 and 1280 for account switching and logout. Cooldown, recovery, polling and backoff checks passed. |
| node tests/postcard-responsive.mjs | Passed 9 widths from 320 to 1440 in both themes, zero reported overflow |
| node tests/delete-modal.mjs | Passed all eight routes including Home after pagination |
| git diff --check | Passed |

The desktop test rendered 15 cards in server order with three browser feed requests. A double activation requested page two once. A simulated upstream 401 caused one refresh and replay behind the proxy. Page three used the original seed despite page two omitting the header. Saving, reacting, opening comments and opening the letter dialog added zero list reads. No live writes were attempted. At 390px in dark mode, two scroll intersections produced two continuations in the same order.

Refresh produced a new seed. A simulated 429 followed by a 503 and success used three attempts at the same seeded page with explicit retries. The test reported a deliberately overlapping response before checking the nine unique rendered rows. It also covered missing and malformed headers, empty tabs, a delayed response during rapid tab changes, session clearing, one unseeded first request per same-document back and forward traversal and one on returning from Saved. A real browser back-forward cache eviction or restoration was not forced.

To repeat Django verification from frontend, export the staging backend apps directory to an isolated location, install its Python dependencies there and put the directory containing apps on PYTHONPATH. Run the Python command above. Browser suites require a production build and local Chrome.
