
---

## `docs/05-privacy-and-anonymity.md`

```markdown
# Privacy & Anonymity

Ornder's core promise: **anonymous content never leaks the author's identity**. This document explains how that promise is enforced at the backend, and what every developer must know to avoid breaking it.

## The anonymity contract

### What "anonymous" means

When a user creates content with `is_anonymous=True`:

1. The **backend** knows the real author (via the `author` FK).
2. The **API** never exposes the author's identity to anyone.
3. Every serializer checks `is_anonymous` and returns a masked `author_info`.
4. Notifications about the content also use masked actor info.

### What "not anonymous" means

When `is_anonymous=False`:

1. The `author_info` shows the author's username, display name, avatar.
2. The author is **clickable** — a link to `/profile/<username>/`.
3. If the author's profile is private, the profile link leads to a private stub.

## The masking contract

Every serializer that returns author info uses the same helper.

### `build_author_info(author, is_anonymous, viewer)` — from `apps/posts/serializers.py`

```python
def build_author_info(author, is_anonymous, viewer=None):
    """
    Return the author chip data.

    Three shapes:
      anonymous → { type: "anonymous", display: "Anonymous", clickable: false }
      private   → { type: "private", display: "Display Name", clickable: false }
      public    → { type: "public", display: "Display Name", username: "...", avatar_url: "...", clickable: true }
    """
    if is_anonymous:
        return {
            'type': 'anonymous',
            'display': 'Anonymous',
            'clickable': False,
            'username': None,
            'avatar_url': None,
        }

    viewer_id = getattr(viewer, 'id', None)
    is_owner = viewer_id and str(viewer_id) == str(author.id)
    if author.is_profile_private and not is_owner:
        return {
            'type': 'private',
            'display': author.display_name or author.username,
            'clickable': False,
            'username': None,
            'avatar_url': author.avatar.url if author.avatar else None,
        }

    return {
        'type': 'public',
        'display': author.display_name or author.username,
        'clickable': True,
        'username': author.username,
        'avatar_url': author.avatar.url if author.avatar else None,
    }

    
Every serializer that returns author info
Serializer|	                     Field|	                            Source|
PostSerializer	                 author_info	          build_author_info
                                                         (post.author, post.is_anonymous, viewer)

CommentSerializer	              author_info            build_author_info
                                                    (comment.author, comment.is_anonymous, viewer)

AnonymousLetterInboxSerializer	sender_info	        build_author_info
                                                (letter.sender, letter.is_sender_anonymous, viewer)

CommunityPostSerializer	        author_info	         build_community_author_info
                                                    (author, is_anonymous, is_admin_post, viewer)

CommunityPostCommentSerializer	author_info	        build_author_info
                                                    (comment.author, comment.is_anonymous, viewer)

DiscussionMessageSerializer 	author_info	         build_author_info
                                                    (message.author, message.is_anonymous, viewer)

NotificationSerializer	        actor_info	        build_actor_info
                                                (notification.actor, notification.target_is_anonymous, viewer)

The critical anonymity bug — fixed
The bug
In notifications, the target_is_anonymous flag was being set from the parent content's anonymity, not the actor's choice.

Broken code:

python
def notify_comment(*, post, comment):
    return create_notification(
        user=post.author,
        actor=comment.author,
        target_is_anonymous=post.is_anonymous,  # ← WRONG: post's anonymity
    )
The security impact:

Anonymous post + public comment → notification masks the public commenter (false positive, not a leak)

Public post + anonymous comment → notification reveals the anonymous commenter (IDENTITY LEAK)

The fix
python
def notify_comment(*, post, comment):
    return create_notification(
        user=post.author,
        actor=comment.author,
        target_is_anonymous=comment.is_anonymous,  # ← FIXED: actor's choice
    )
Same fix applied to notify_reply, notify_discussion_message.

Rule: target_is_anonymous is set from the actor's anonymity on the specific content being acted on, not from any parent content.

Exception — reactions
For reactions, target_is_anonymous uses post.is_anonymous:

python
def notify_reaction(*, post, reactor, reaction_type):
    return create_notification(
        user=post.author,
        actor=reactor,
        target_is_anonymous=post.is_anonymous,
    )
Why: reactions don't have their own anonymity flag. Reacting to an anonymous post is inherently anonymous — the reactor doesn't get "named." So the notification follows the post's anonymity.

Title masking — removed
The bug
The previous _mask_title() regex:

python
def _mask_title(title):
    # Replaces any "username-like" token with "Someone"
    ...
    if '_' in token or '@' in token or token.lower() == token:
        return 'Someone'
False positives: any lowercase word (your, post, comment, new) matched. Titles like "New comment on your post" became "New comment on Someone post."

The fix
The regex was removed. Titles are now pass-through:

python
def get_masked_title(self, obj):
    """
    Pass-through — titles are built from static templates in
    create.py and can never contain usernames. The `masked_title`
    field name is preserved for API contract compatibility.
    """
    return obj.title
Anonymity is enforced at the actor_info level, not the title.

Rule: notification titles are ALWAYS built from static templates. Never include user-controlled content (usernames, display names, emails) in a title.

What cannot leak
Anonymous post author
PostSerializer never returns author FK directly

author_info.username = null when is_anonymous=True

author_info.avatar_url = null when is_anonymous=True

author_info.display = "Anonymous"

author_info.type = "anonymous"

Anonymous comment/reply author
CommentSerializer never returns author FK

author_info masked the same way

author_info.is_op shows if the comment is by the OP (but only when the post is anonymous) — the OP identity is not revealed

Notifications to the post author use comment.is_anonymous for masking

Anonymous letter sender
AnonymousLetterInboxSerializer never returns sender FK

sender_info masked based on letter.is_sender_anonymous

Sender cannot be replied to (letters are one-way)

Private profile identity
PublicProfileView returns PrivateUserSerializer to non-owners

Private user details:

id — yes

username — yes

display_name — yes

avatar_url — yes

is_private — yes

bio — no (absent from PrivateUserSerializer)

email — never

relationship flags — never

Private profiles are not "hidden." The profile exists — you just can't see the full details. This is by design: a user who goes private still exists on the platform.

Blocked user identity
Posts from blocked users are excluded from the feed (via PostQuerySet.visible_to)

Comments from blocked users are excluded from comment lists

Interactions are silently refused (no 403 with "you are blocked" — 403 with generic "Unavailable.")

The blocked user cannot see the blocker's content

The blocker cannot see the blocked user's content

Block is symmetric in effect, asymmetric in origin: A blocks B → neither sees the other's content. B does not know they've been blocked.

The ID exposure rules
UUIDs vs. usernames
User id (UUID) is exposed in API responses — used for references (e.g. user_id in admin actions)

User username is exposed in API responses — used for URLs

Neither is the same as "exposing identity" — identity is contextual

When UUID is safe to expose
In an authenticated context (your own data)

In a moderator/admin context (audit)

When UUID should NOT be exposed
In a public API response — the frontend should use username or author_info

In anonymous content's API response — never

In notifications about anonymous content — the actor_info mask prevents this

The frontend's role
The web frontend has two layers of defense:

Renders based on author_info.type — shows "Anonymous" when type === "anonymous".

Some components suppress certain fields as a defensive measure.

The backend is the source of truth. The frontend cannot reveal what the backend has hidden.

Note: the frontend's suppression was defensive — it was hiding identities that the backend was leaking (before the recent fix). Now that the backend is fixed, the frontend doesn't need to suppress anything — it renders author_info verbatim.

New content types — a checklist
When adding a new content type that can be authored by users:

□ Include an is_anonymous BooleanField (default True)
□ Serializer uses build_author_info(author, is_anonymous, viewer)
□ Notifications about this content use content.is_anonymous for masking
□ Any create_notification call sets target_is_anonymous from the actor's choice on the specific content
□ Test that a public/private toggle on the content changes the API response
□ Test that an anonymous author never appears in any response field
Community-specific rules
Admins are always public
Within a community, admins are never anonymous. Their posts and discussions show their real identity. This is a trust contract — community members know who is moderating.

is_admin_post=True → is_anonymous is ignored (always public)

CommunityPost.author_info for admin posts: real author

Discussion.admin_info: always real admin

DiscussionMessage.author_info for admin messages: real admin

Moderators are public
Similar to admins — moderator posts show real identity.

Members can be anonymous
Community posts by members: is_anonymous respected

Discussion messages by members: is_anonymous respected

Media forces public
If a community post has media (image or video):

is_anonymous is forced to False

The reasoning: media can identify the author (a selfie, a unique photo). We don't want the platform to falsely promise anonymity for media.

Testing anonymity
The best test for anonymity leaks:

Create content as user A with is_anonymous=True

Query the API as user B (not A)

Inspect the raw response — check every field, every nested object

Confirm A's username, avatar, email, UUID never appear anywhere

Confirm author_info.username === null, author_info.avatar_url === null

The test file apps/notifications/tests/test_notification_integration.py has TestAnonymityProtection which validates this for notifications.

Known limitations
Admin access
Django admins (staff) can see the real author of any content — this is required for moderation. This is not a leak — it's an intentional privilege.

Law enforcement / abuse requests
The platform can (and should) reveal authorship in response to valid legal requests. This is documented in the terms of service. The anonymity is from other users, not from the platform.

Screenshot / external sharing
If a user posts anonymously and then shares a screenshot of their own post elsewhere, that's their choice. The platform's anonymity protects against other users, not against the user's own actions.

The rule for new developers
Before any code change:

Ask: "Does this change add a new way for an anonymous user's identity to leak through an API response?"

If yes: don't ship it. If unsure: ask.

After any code change:

Search the diff for author_info, actor_info, sender_info, is_anonymous, target_is_anonymous. Any of these in the changed code means you've touched the privacy contract.

Run the full test suite — the anonymity tests will catch regressions.