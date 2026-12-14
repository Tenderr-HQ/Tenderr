# Ornder Communities V2 implementation report

14 December 2026 | Frontend working tree on feature/frontend | Backend reference origin/feature/backend at 553ab36

The audit used the entire working copy of [communities-v2.md](../docs/communities-v2.md), including its existing local edit. Backend source was read through Git. No backend changes, live mutations, commits or pushes were made.

## Compliance matrix

**T** means implemented and tested in the frontend. Browser tests use isolated fixtures for authenticated states unavailable to the test session. **I** means implemented but awaiting backend integration or verification with real accounts. **B** means blocked by missing or incompatible backend functionality. **N** means not implemented. No independent frontend feature was deliberately deferred. A T does not certify production credentials, permissions, data or delivery.

| Section | Requirement | Status | Evidence and limitations |
|---|---|---|---|
| 9.1 | Discover, Suggested communities, Trending articles in order | T | V2 is the default. The directory is expandable and remains available after hub failure. Tested headings, empty results, 500 and retry. |
| 9.1 | Random five, last seven days, unjoined, horizontal scroll | T | Django samples and excludes joined communities. Client limits to five, checks age, archive and approval, and removes joined items. Live hub returned no Discover items. |
| 9.1 | Community, type, masked author, 100 characters and linked cards | T | Badges use suggestions or directory lookup by community ID. A missing directory match can leave a badge unavailable. Cards include community context in links. |
| 9.1 | Five suggestions by membership, Join, optimistic state, rollback | T | Browser exercised delayed success and a 403. Membership events invalidate cached hub data. Joined filter and directory pagination remain available. |
| 9.1 | Vertical five trending articles from 30 days with title, author, excerpt and badge | T | Uses server order and checks kind, status, date and archive state. |
| 9.1 | Reaction counts and combined engagement ranking | B | Only comment totals are available. No fabricated totals. See contract notes. |
| 9.1 | 60-second stale interval and mobile refresh | T | Per-account request cache, focus freshness check, manual refresh and downward touch gesture. Tested focus and synthetic touch events. |
| 9.2 | Banner, purple fallback, circular 80px icon, name, description and three counts | T | Uses directory member count when missing, plus two kind-specific page counts. Live responses checked. |
| 9.2 | Join, Leave, shields, social icons, admin Manage link | T | Tested joining, leaving, hiding absent links and role visibility. Only HTTP(S) and safe site-relative URLs render. |
| 9.2 | Posts default, Articles tab, Discussions and create links | T | The two feeds use kind. Discussions retain separate URLs. Legacy creation redirects to the new post form. |
| 9.2 | Masking, 200-character preview, Read more, titles, cover and media | T | Feed, cards and article formatting exercised. Image/video rendering uses media_type and media_url. Real uploaded media delivery still needs verification. |
| 9.2 | Menu, delete flag, pin and visibility | T | Verified pin and deletion, moderator exclusions and denied pending deep links. Reuses sharing, copying, author blocking and post information. |
| 9.2, 9.5 | Pending review, status badges, Approve, Reject and reason validation | T | Shared card for posts and articles. Tested filtered pending posts, disabled blank rejection and confirmed responses. |
| 9.3 | Post without title, 2,000-character limit and optional upload | T | Tested title omission, limit, anonymous default, media disclosure and removal. |
| 9.3 | Required article title, Tiptap HTML, formatting controls and optional cover | T | Verified 300-character input, toolbar availability, bold HTML and multipart cover. |
| 9.3 | All documented title lengths and long article storage | B | Backend rejects titles over 200 and serialized content over 5,000. Form warns and surfaces server errors. |
| 9.3 | Anonymous by default for members, public for staff | T | Tested text post and staff article bodies. Media forces public attribution in Django, disclosed before submission. |
| 9.3 | Anonymous media where requested | B | Serializer overrides the flag. No anonymous upload promise. |
| 9.3 | Multipart kind, conditional title, content, is_anonymous, optional media and status confirmation | T | Tested pending versus approved responses. Unexpected IDs, kinds or statuses do not produce publication success. |
| 9.4 | Direct detail GET and bare links | I | Client requests the specified endpoint first. Tested success, failure, access checks and contextual feed fallback. Bare links outside the hub need the missing endpoint. |
| 9.4 | Back link, linked badge, type, title, author, time, full media, line breaks and sanitized body | T | Browser checked post and article detail. DOMPurify HTML profile removes script, event-handler and javascript link test cases. |
| 9.2, 9.4 | Love, Me too and Send letter | B | Controls are disabled with an explanation. Existing feed operations target a different model. |
| 9.4 | Chronological comments, anonymous creation, one level of replies, pagination | T | Tested parent IDs, local reply placement, top-level-only Reply, masking and next-page handling. Uses only Communities comment routes. |
| 9.4 | Reload historic reply bodies | B | Backend supplies counts only. Newly returned replies render locally. Missing replies are disclosed after refresh. |
| 9.4, 9.5 | Remove comments and discussion messages with reason | T | Tested both dialogs and request bodies. Respects staff role and explicit comment removal denial. |
| 9.5 | Warn member from roster or identifiable community author | T | Tested both paths, warning rule text and server feedback. No anonymous profile lookup. Django owns suspension. |
| 9.6 | Admin guard, redirect, Overview, Members and Moderators | T | Tested moderator redirect, both overview URLs and admin access. Suspended access is restricted. |
| 9.6 | Seven metrics, colors, 10 and 5 capacity indicators | T | Seven rendered statistics, native progress bars and assignment caps. |
| 9.6 | Paginated responsive roster, avatar, role, joined date, warnings and suspension | T | Tested pagination, mobile width and member dialog. Uses API identity fields and a full profile link. |
| 9.6 | Member details, history and remaining suspension | T | Dialog includes suspension end, reason and remaining days when supplied. Warning history supports pagination. |
| 9.6 | Warn, suspend with days and reason, unsuspend, remove, promote, demote and assign admin | T | Browser exercised all supported writes and roster reloads. No admin demotion was invented. |
| 9.6 | Filtered moderator list and searchable member selector | T | Filters all roster pages because the backend lacks a role or search parameter. Verified search and both limits. |
| 9.6 | 400, 403 and 404 | T | Tested validation message, permission denial and member-not-found feedback. Dialog shows inline errors and triggers a toast. |
| 10 | Visibility, safe social links, role controls, privacy, sanitized HTML and shallow replies | T | Checked non-member, member, suspended member, moderator and admin. Explicit can_moderate false overrides role on content. |
| 11 | API, header, tabs, cards, editor, detail, comments, moderation, management, confirmations and hub | T | Existing V2 components activated and reconciled. Missing server operations remain identified above. |
| 12 | Timed discussions, admin creation, messages and anonymity | T | Live discussion reads, browser creation with future close time, anonymous message and removal. Timer expiry and Celery were not run. |
| 12 | Same list/detail paths, separate feed comments, navigation, authentication, email | T | Build and route checks, targeted browser coverage and five email tests. No live login or main-feed write was performed. |
| All | End-to-end authenticated integration | I | No live role accounts or populated test community were available. All mutation checks were isolated. |

## Contract findings

- **Detail.** The Django URL table has no GET `communities/posts/{id}/`. A 404, 405 or 501 can fall back to `communities/{slug}/posts/?kind=...` using context in frontend links. A bare ID can resolve through a matching hub item. The fallback never retries 403 or sends IDs to the feed. A direct GET is needed for reliable arbitrary bare links.
- **Engagement.** CommunityPostSerializer exposes comments_count but no reaction totals. The trending service uses Count('comments') alone. The reaction toggle and letter send views look up apps.posts.Post. The feed reporting handler also lacks a CommunityPost target. Community message reporting remains available.
- **Comments.** CommunityPostCommentListView filters parent__isnull=True. Its serializer sends replies_count without reply bodies, and there is no reply list URL. CommunityPostSerializer hardcodes comments_disabled=True as a placeholder while the documented comment routes accept approved posts. The frontend uses those routes and respects their errors, can_reply and can_remove. The server permits authenticated verified commenters without a membership check. Suspended viewers are restricted in the UI.
- **Creation.** The backend constants are COMMUNITY_POST_TITLE_MAX=200 and COMMUNITY_POST_CONTENT_MAX=5000 for both kinds. The UI follows the specified 300-character article title and 2,000-character post limits. Media is capped at 50 MB and forces is_anonymous=False. Discussion limits are separately 300 and 3,000.
- **Membership and counts.** The slug route precedes me/, which returned 404. The current roster serializer also lacks the older nested community object. Profile fallback uses paginated directory is_member. Detail omitted member_count, post_count and article_count in live checks. The directory post_count includes both kinds. Header totals use filtered list counts, so staff can see larger totals. Hub items contain a community ID rather than a full badge.
- **Permissions.** Django derives viewer_role from membership, but some views check separate admin/moderator relations. The roster can return an empty list for unauthorized users. The client guards management before loading it and honors explicit flags. Admin assignment does not remove an existing moderator relation in the reviewed service. Server analytics remain authoritative. Automatic suspension is 90 days after three warnings in seven days.
- **Specification decisions.** Section 10 controls pinning and redirects. Only admins may pin. Non-admin management visitors return to the community. The overview renders the seven enumerated metrics. The existing timed-discussion anonymity toggle remains independent of public staff publishing.

## Routes and client API

The only newly added page is `/communities/[slug]/manage/analytics`. Existing hub, detail, create, detail-by-ID, manage, members and moderators routes now run without the V2 environment switch. The older `/communities/[slug]/posts/create` redirects to `/communities/[slug]/create?kind=post`. Discussions and their URLs remain available.

No new HTTP endpoint was invented. The existing V2 HTTP functions were already present. The public getCommunity, getCommunityPosts and createCommunityPost exports now point to the V2 implementations. The new permission helpers are canPublish, canReview and visiblePost. Membership changes invalidate hub data through membershipChanged and membershipRevision.

The integrated API surface also includes getCommunities, getMyCommunities, joinCommunity, leaveCommunity, getCommunityHub, getCommunityV2, getCommunityPostsV2, getNextCommunityPage, createCommunityPostV2, deleteCommunityPost, getCommunityPost, getCommunityPostComments, createCommunityPostComment, removeCommunityComment, pinCommunityPost, approveCommunityPost, rejectCommunityPost, warnCommunityMember, removeDiscussionMessage, getCommunityAnalytics, getCommunityMembers, getUserWarnings, suspendCommunityMember, unsuspendCommunityMember, removeCommunityMember, assignCommunityModerator, removeCommunityModerator and assignCommunityAdmin. Existing discussion clients remain in use.

## Verification

- Production build passed with 57 static pages generated. TypeScript no-emit check passed.
- Changed-file ESLint passed with three existing image warnings on the profile page. Git whitespace check passed.
- Run `npm run build`, then `npm run test:communities` with Chrome installed. The test starts the local build on loopback port 3487. Chrome passed at 375 and 1440 pixel widths with theme variable checks, synthetic touch, route guards, error handling, content and membership scenarios. Fixtures represent otherwise unavailable authenticated responses. No production write requests were made.
- `npm run test:email` passed all five tests.
- Read-only live checks passed for hub, directory, detail, both kind lists, discussion list, discussion detail and messages. The available community had zero posts, zero articles, one discussion and zero messages. Analytics returned 401 without credentials. No real approvals, warnings, account changes, uploads or notification delivery were attempted.

## Frontend file inventory

Paths are relative to frontend. The existing change to ../docs/communities-v2.md is excluded.


- Modified `app/(dashboard)/communities/[slug]/create/page.tsx`
- Modified `app/(dashboard)/communities/[slug]/discussions/create/page.tsx`
- Modified `app/(dashboard)/communities/[slug]/discussions/page.tsx`
- Modified `app/(dashboard)/communities/[slug]/manage/layout.tsx`
- Modified `app/(dashboard)/communities/[slug]/page.tsx`
- Modified `app/(dashboard)/communities/[slug]/posts/create/page.tsx`
- Modified `app/(dashboard)/communities/discussions/[id]/page.tsx`
- Modified `app/(dashboard)/communities/page.tsx`
- Modified `app/(dashboard)/communities/posts/[id]/page.tsx`
- Modified `app/(dashboard)/profile/page.tsx`
- Modified `components/communities/community-list.tsx`
- Removed `components/communities/community-post-composer.tsx`
- Modified `components/communities/v2/community-detail.tsx`
- Modified `components/communities/v2/create-content.tsx`
- Modified `components/communities/v2/hub.tsx`
- Modified `components/communities/v2/manage.tsx`
- Modified `components/communities/v2/post-detail.tsx`
- Modified `components/communities/v2/shared.tsx`
- Modified `components/posts/PostCardTools.tsx`
- Modified `lib/api/communities-v2.ts`
- Modified `lib/api/communities.ts`
- Modified `lib/api/types.ts`
- Modified `package-lock.json`
- Modified `package.json`
- Added `app/(dashboard)/communities/[slug]/manage/analytics/page.tsx`
- Added `communities-v2-report.md`
- Added `tests/communities.mjs`
