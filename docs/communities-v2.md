## What a community is now

A community is a **curated hub with two content types** (posts and articles), a **moderator/admin hierarchy**, and a **manage dashboard** for the team running it. Members can join, post, comment, and be warned or suspended for violations.

## The pages to build

text

```
/communities                              → Hub page (3 sections)
/communities/[slug]                       → Community detail (2 tabs: Posts, Articles)
/communities/[slug]/create                → Create post or article
/communities/[slug]/manage                → Admin manage dashboard
/communities/[slug]/manage/members        → Member roster + actions
/communities/[slug]/manage/analytics      → Analytics dashboard (optional, can live in /manage)
/communities/posts/[id]                   → Single post/article detail with comments
```

---

## 9.1 The Hub page (`/communities`)

This is the landing page. It has **three vertical sections** below the page title.

### Section 1 — Discover

A horizontal scroll of **5 random posts/articles** from the last 7 days across **all communities the user hasn't joined**. Each card shows:

- Community badge (icon + name)
- Content type icon: 📝 for post, 📄 for article
- Author chip (masked if anonymous)
- First 100 chars of content
- Reaction count + comment count

**Clicking a card** → navigates to `/communities/posts/[id]`.

### Section 2 — Suggested communities

A horizontal scroll of **5 communities** the user hasn't joined, ordered by member count. Each card is a `<CommunityCard>` with a **"Join"** button.

On join:

1. Optimistic update — flip `is_member` to true.
2. Call `joinCommunity(slug)`.
3. On success, remove from the list (the backend won't show it again).
4. On error, revert.

### Section 3 — Trending articles

A vertical list of **5 top-engagement articles** from the last 30 days. Each shows:

- Community badge
- Article title (large, bold)
- Author chip
- Engagement count (comments + reactions)
- Short excerpt

**Clicking** → `/communities/posts/[id]`.

### The API

typescript

```
// lib/api/communities.ts — add this

export interface HubResponse {
  random_posts: CommunityPostDto[];
  suggested_communities: CommunityDto[];
  trending_articles: CommunityPostDto[];
}

export async function getCommunityHub(): Promise<HubResponse> {
  const { data } = await apiClient.get<HubResponse>('communities/hub/');
  return data;
}
```

**Refreshing:** `staleTime: 60_000` on the query so the hub doesn't hammer the backend on tab focus. Add a pull-to-refresh on mobile.

---

## 9.2 Community detail page (`/communities/[slug]`)

This is the main community page. It has:

### Header

- Banner image (or solid purple)
- Community icon (circular, 80x80)
- Name + description
- **Member count**, post count, article count
- **Join/Leave** button (or "Leave" if member)
- **Viewer role badge** if admin or moderator (shield icon + "Admin" / "Moderator")
- **Social links row:** X (Twitter), Instagram, LinkedIn, Discord, Website — each is an icon that opens in a new tab. Only render an icon if the URL is present.
- **"Manage" button** visible only to admins

### Tabs

Two tabs:

- **Posts** (default) — same as before, but now respects the moderation workflow
- **Articles** — long-form articles with titles

### The Posts tab

- Shows approved posts (for non-moderators) or all posts with status badges (for moderators).
- Each post is a card with:
  - Author chip (mask + "Anonymous" or real avatar)
  - Content (first 200 chars + "Read more" if truncated)
  - Media (image or video) if attached
  - Reaction buttons + comment count
  - **"..." menu** with:
    - Delete (if `can_delete`)
    - Pin (if `can_moderate` or admin)

**"Create post" button** at the top-right of the tab → `/communities/[slug]/create?kind=post`.

### The Articles tab

- Same layout, but each card shows the **title** prominently above the content.
- Long-form layout: title, author, cover image (if any), then the content.
- **"Create article" button** → `/communities/[slug]/create?kind=article`.

### What moderators see (extra UI)

For admins and moderators, the tab adds:

- A **"Pending review"** filter at the top (shows posts with `status === 'pending'`).
- Each pending post card has **Approve** and **Reject** buttons.
- Clicking Reject opens a dialog for the reason (required).

### The API

typescript

```
// lib/api/communities.ts

export async function getCommunity(slug: string): Promise<CommunityDetailDto> {
  const { data } = await apiClient.get<CommunityDetailDto>(`communities/${slug}/`);
  return data;
}

export async function getCommunityPosts(
  slug: string,
  kind: 'post' | 'article' = 'post',
): Promise<Paginated<CommunityPostDto>> {
  const { data } = await apiClient.get<Paginated<CommunityPostDto>>(
    `communities/${slug}/posts/`, { params: { kind } },
  );
  return data;
}
```

---

## 9.3 Create post or article page (`/communities/[slug]/create`)

A single page that handles both kinds, differentiated by the `?kind=` query param.

### For `kind=post`

- **No title field.**
- Rich textarea for content (max 2000 chars).
- Optional media upload (image or video).
- **Anonymous toggle** (defaults ON for members, hidden for admins).
- Submit → `createCommunityPost(slug, { kind: 'post', content, media, is_anonymous })`.
- After submit: **show a banner** — "Your post is under review. Moderators will approve it shortly." (for members) or "Post published." (for admins/mods).

### For `kind=article`

- **Title input** (required, max 300 chars).
- **Rich text editor** — use **Tiptap** or **Lexical** (both have React bindings). Linkedin-style toolbar with bold, italic, bullet lists, headings, links.
- Optional cover image.
- **Anonymous toggle** (same rules).
- Submit → `createCommunityPost(slug, { kind: 'article', title, content: JSON.stringify(editorContent), media, is_anonymous })`.

**Important:** store the article content as **HTML string or JSON**, not Markdown. When rendering the article detail page, use `dangerouslySetInnerHTML` with a sanitizer (`DOMPurify`) to render it safely.

### The API

typescript

```
export interface CreateCommunityPostPayload {
  kind: 'post' | 'article';
  title?: string;          // required for article, absent for post
  content: string;
  media?: File | null;
  is_anonymous: boolean;
}

export async function createCommunityPost(
  slug: string,
  payload: CreateCommunityPostPayload,
): Promise<CommunityPostDto> {
  const form = new FormData();
  form.append('kind', payload.kind);
  if (payload.title) form.append('title', payload.title);
  form.append('content', payload.content);
  form.append('is_anonymous', String(payload.is_anonymous));
  if (payload.media) form.append('media', payload.media);

  const { data } = await apiClient.post<CommunityPostDto>(
    `communities/${slug}/posts/create/`, form, withMultipart(),
  );
  return data;
}
```

---

## 9.4 Single post/article detail (`/communities/posts/[id]`)

This is where users read the full content and comment.

### Layout

- **Back button** → returns to the community.
- **Community badge** — clickable, goes to `/communities/[slug]`.
- **Content type icon** — 📝 or 📄.
- **Title** (if article).
- **Author chip** — same mask/avatar rules as before.
- **Timestamp** — relative ("2h ago").
- **Content** — full rendering.
  - For articles: HTML rendering with `DOMPurify`.
  - For posts: plain text with line breaks preserved.
- **Media** — image or video, full width.
- **Reaction bar** (Love + Me too + Send letter, same pattern as posts).
- **Comment section below.**

### Comments section

Same rules as the main feed's comments:

- Top-level comments only, sorted chronological.
- Each comment has a "Reply" button if it's top-level.
- Replies shown indented below their parent.
- Anonymity mask respected.
- **Moderators can remove any comment** — the "..." menu on each comment has a "Remove" option (only visible to mods/admins). Clicking opens a dialog for the reason.

### The API

typescript

```
export async function getCommunityPost(postId: string): Promise<CommunityPostDto> {
  const { data } = await apiClient.get<CommunityPostDto>(`communities/posts/${postId}/`);
  return data;
}

export async function getCommunityPostComments(
  postId: string,
): Promise<Paginated<CommunityCommentDto>> {
  const { data } = await apiClient.get<Paginated<CommunityCommentDto>>(
    `communities/posts/${postId}/comments/`,
  );
  return data;
}

export async function createCommunityPostComment(
  postId: string,
  payload: { content: string; parent?: string | null; is_anonymous: boolean },
): Promise<CommunityCommentDto> {
  const { data } = await apiClient.post<CommunityCommentDto>(
    `communities/posts/${postId}/comments/create/`, payload,
  );
  return data;
}

export async function removeCommunityComment(
  commentId: string,
  reason: string = '',
): Promise<void> {
  await apiClient.post(
    `communities/posts/comments/${commentId}/remove/`, { reason },
  );
}
```

---

## 9.5 Moderator actions

These are UI elements scattered across the community detail page. They're **only visible to users whose&#x20;**`viewer_role`**&#x20;is&#x20;**`moderator`**&#x20;or&#x20;**`admin`.

### Approve/Reject on pending posts

- Each pending post card shows two buttons:
  - **✅ Approve** — calls `approveCommunityPost(postId)`.
  - **❌ Reject** — opens a dialog for the reason (required), then calls `rejectCommunityPost(postId, reason)`.

typescript

```
export async function approveCommunityPost(postId: string): Promise<CommunityPostDto> {
  const { data } = await apiClient.post(`communities/posts/${postId}/approve/`);
  return data;
}

export async function rejectCommunityPost(
  postId: string,
  reason: string,
): Promise<CommunityPostDto> {
  const { data } = await apiClient.post(
    `communities/posts/${postId}/reject/`, { reason },
  );
  return data;
}
```

### Warn a member

Accessible from the **manage dashboard** (see 9.6) or from a member's profile in the community. Opens a dialog with:

- **Reason** (required, text input).
- **"Issue warning"** button.

typescript

```
export async function warnCommunityMember(
  slug: string,
  userId: string,
  reason: string,
): Promise<{ warning_count: number; is_suspended: boolean }> {
  const { data } = await apiClient.post(
    `communities/${slug}/members/${userId}/warn/`, { reason },
  );
  return data;
}
```

**The backend applies the auto-suspension rule:** 3 warnings within 7 days → 3-month suspension. The dialog should show a warning: *"3 warnings within 7 days results in automatic suspension."*

### Delete a discussion message

- In any discussion thread, moderators see a **"..." menu** on every message with a **"Remove message"** option.
- Clicking opens a dialog for the reason.
- On confirm → call `removeDiscussionMessage(messageId, reason)`.

typescript

```
export async function removeDiscussionMessage(
  messageId: string,
  reason: string = '',
): Promise<void> {
  await apiClient.post(
    `communities/discussions/messages/${messageId}/delete/`, { reason },
  );
}
```

---

## 9.6 Manage dashboard (`/communities/[slug]/manage`)

**Only visible to admins** (`viewer_role === 'admin'`). The route should 404 for moderators and members.

### Layout

Sidebar navigation:

- **Overview** (analytics)
- **Members** (roster + actions)
- **Moderators** (assign/remove)

### Overview page

Six stat cards:

- Member count
- Moderator count / 10 (with progress bar if close to cap)
- Admin count / 5 (same)
- Pending posts (amber)
- Approved posts (green)
- Rejected posts (red)
- Suspended members (purple)

### Members page

A table of every member with:

| **Column** | **Content**                                          |
| :--------- | :--------------------------------------------------- |
| Avatar     | Circular avatar or mask icon                         |
| Name       | Display name + @username                             |
| Role       | Badge: Admin / Moderator / Member                    |
| Joined     | "Joined 3 months ago"                                |
| Warnings   | Count + warning icon if > 0                          |
| Status     | Active / Suspended (with end date)                   |
| Actions    | Dropdown with: Promote to Moderator, Suspend, Remove |

**Clicking a row** opens a detail panel showing:

- User's full profile info
- **Warning history** (list of warnings with issued_by, reason, timestamp)
- **Suspension status** (if suspended, shows remaining days)
- **Actions:** Unsuspend, Remove, Promote/Demote

### Moderators page

Same as Members but filtered to moderators only. Has an **"Assign moderator"** button at the top that opens a search dropdown of current members.

### The API

typescript

```
// Analytics
export interface CommunityAnalytics {
  member_count: number;
  moderator_count: number;
  admin_count: number;
  pending_posts: number;
  approved_posts: number;
  rejected_posts: number;
  suspended_members: number;
}

export async function getCommunityAnalytics(slug: string): Promise<CommunityAnalytics> {
  const { data } = await apiClient.get(`communities/${slug}/manage/analytics/`);
  return data;
}

// Members
export interface CommunityMembership {
  id: number;
  user: { id: string; username: string; display_name: string; avatar_url: string | null };
  role: 'admin' | 'moderator' | 'member';
  joined_at: string;
  is_suspended: boolean;
  suspended_until: string | null;
  suspension_reason: string;
  warning_count: number;
}

export async function getCommunityMembers(slug: string): Promise<Paginated<CommunityMembership>> {
  const { data } = await apiClient.get(`communities/${slug}/manage/members/`);
  return data;
}

// Warnings for a specific user
export interface CommunityWarning {
  id: string;
  reason: string;
  issued_by: string;
  issued_by_name: string;
  created_at: string;
}

export async function getUserWarnings(
  slug: string,
  userId: string,
): Promise<Paginated<CommunityWarning>> {
  const { data } = await apiClient.get(
    `communities/${slug}/manage/members/${userId}/warnings/`,
  );
  return data;
}

// Admin actions
export async function suspendCommunityMember(
  slug: string, userId: string, days: number, reason: string,
): Promise<void> {
  await apiClient.post(
    `communities/${slug}/members/${userId}/suspend/`, { days, reason },
  );
}

export async function unsuspendCommunityMember(
  slug: string, userId: string,
): Promise<void> {
  await apiClient.post(`communities/${slug}/members/${userId}/unsuspend/`);
}

export async function removeCommunityMember(
  slug: string, userId: string,
): Promise<void> {
  await apiClient.post(`communities/${slug}/members/${userId}/remove/`);
}

export async function assignCommunityModerator(
  slug: string, userId: string,
): Promise<CommunityMembership> {
  const { data } = await apiClient.post(
    `communities/${slug}/moderators/assign/`, { user_id: userId },
  );
  return data;
}

export async function removeCommunityModerator(
  slug: string, userId: string,
): Promise<void> {
  await apiClient.post(
    `communities/${slug}/moderators/remove/`, { user_id: userId },
  );
}

export async function assignCommunityAdmin(
  slug: string, userId: string,
): Promise<CommunityMembership> {
  const { data } = await apiClient.post(
    `communities/${slug}/admins/assign/`, { user_id: userId },
  );
  return data;
}
```

**Error handling:**

- `400` with "already has the maximum of X" → show a toast.
- `403` → toast "You don't have permission."
- `404` → toast "Member not found."

---

## 10. UX rules the frontend MUST enforce

| **Rule**                                                    | **Why**                        | **How**                                                                                                     |
| :---------------------------------------------------------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------- |
| Never show pending/rejected content to non-moderators       | Privacy + moderation integrity | The backend filters it; the frontend should also hide any `status !== 'approved'` card when `!can_moderate` |
| Social icons only render if URL present                     | Visual noise prevention        | Check each URL field before rendering                                                                       |
| Posts have no title; articles require one                   | Design contract                | Hide the title input for `kind=post`; make it required for `kind=article`                                   |
| Anonymous toggle defaults ON for members, hidden for admins | Trust contract                 | `viewer_role === 'admin'` or `'moderator'` → hide toggle, force public                                      |
| Auto-suspend warning shown in the warn dialog               | Transparency                   | Show the 3-in-7 rule in the dialog subtitle                                                                 |
| Manage dashboard is admin-only                              | Role enforcement               | Redirect non-admins to `/communities/[slug]`                                                                |
| Moderators see pending tab, members do not                  | Role-scoped UI                 | Conditional render based on `viewer_role`                                                                   |
| Pin button only for admins                                  | Permission                     | Check `viewer_role === 'admin'`                                                                             |
| Comment reply limited to top-level                          | Same rule as feed              | If `parent` already set, hide reply button                                                                  |
| The article content is sanitized HTML                       | XSS prevention                 | Use `DOMPurify` with `USE_PROFILES: { html: true }`                                                         |

---

## 11. Build order

1. **Update&#x20;**`lib/api/communities.ts` with all the new functions and types.
2. `CommunityDetailHeader` — banner, icon, socials, join/leave button.
3. **Tabs component** with Posts / Articles.
4. `CommunityPostCard` — supports both kinds; shows status badge if `can_moderate`.
5. `/communities/[slug]/create` with `kind` query param.
6. **Article editor** using Tiptap/Lexical.
7. `/communities/posts/[id]` — full content + comments.
8. `CommunityPostComments` — same pattern as the main feed's comment section.
9. **Moderator actions UI** — approve/reject buttons on pending cards.
10. `/communities/[slug]/manage` — analytics cards first, then members table.
11. **Warning, suspension, promotion dialogs** — each is a `<ConfirmDialog>` variant.
12. `/communities`**&#x20;hub page** with the three sections.

---

## 12. What stayed the same

Everything from the previous communities build is preserved:

- Discussions (timed, admin-created, moderated) — **unchanged**.
- Community list and detail pages — **same URLs**, but the detail now has tabs.
- Post comments on the main feed — **unaffected** by community post comments.
- The anonymity rules — **identical** in posts, articles, and comments.
