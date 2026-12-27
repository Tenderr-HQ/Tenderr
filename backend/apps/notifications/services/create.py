"""
Factory functions for creating notifications.

TRANSACTION SAFETY:
  All helpers must be called INSIDE the same transaction as the
  interaction that triggers them. If the interaction rolls back,
  the notification is rolled back with it. See the view-level
  integration in Fix 2 below.

ANONYMITY CONTRACT (CRITICAL):
  `target_is_anonymous` is set from the ACTOR'S choice on the
  specific content, not from any parent content. Specifically:
    - Comment notification → `comment.is_anonymous`
    - Reply notification → `reply.is_anonymous`
    - Letter notification → `letter.is_sender_anonymous`
    - Reaction notification → `post.is_anonymous` (reactions
      are always anonymous — see note below)
    - Discussion message → `message.is_anonymous`

  This corrects a previous defect where the notification was
  masked based on the parent post's anonymity, not the actor's.
"""
import logging

from apps.notifications.models import Notification

logger = logging.getLogger(__name__)


# Low-level creator

def _send_push_for_notification(notification):
    """
    Push delivery for a notification.

    - Skips if the user has push disabled for this type
    - Skips if the content is not visible yet (moderation pending)
    - Uses a Celery task so the API request doesn't block
    """
    from apps.notifications.tasks import send_push_task
    try:
        send_push_task.delay(notification.id)
    except Exception:
        logger.exception('Failed to enqueue push task for notification %s', notification.id)


def create_notification(
    *,
    user,
    actor=None,
    type: str,
    title: str,
    body: str = '',
    link: str = '',
    target_is_anonymous: bool = True,
) -> Notification | None:
    """
    Insert a notification row.

    Returns None (skips insert) if:
      - `user` is None
      - `actor` is the same user (never notify yourself)
      - `type` is not a known type
    """
    if user is None:
        return None
    if actor is not None and actor.id == user.id:
        return None

    from apps.notifications.constants import NOTIFICATION_TYPES
    valid_types = {t[0] for t in NOTIFICATION_TYPES}
    if type not in valid_types:
        logger.warning('create_notification: unknown type %s; skipping.', type)
        return None

    return Notification.objects.create(
        user=user,
        actor=actor,
        type=type,
        title=title,
        body=body,
        link=link,
        target_is_anonymous=target_is_anonymous,
    )

    # Send push asynchronously — never block the request
    # _send_push_for_notification(notification)


    # Schedule push delivery AFTER the enclosing transaction commits.
    # If the interaction that triggered this notification rolls back,
    # transaction.on_commit will not fire — so no orphaned push is sent.
    #
    # transaction.on_commit is safe to call even when not inside an
    # atomic block — Django executes the callback immediately.
    from django.db import transaction
    transaction.on_commit(
        lambda nid=notification.id: _schedule_push(nid)
    )

    return notification

# Domain-event helpers

def notify_comment(*, post, comment) -> Notification | None:
    """
    A new top-level comment was created on a post.
    Recipient: post's author.
    Actor: commenter.

    ANONYMITY: Uses the COMMENT'S is_anonymous, not the post's.
    A user who comments publicly on an anonymous post is notifying
    as a public user — the notification shows their real name.
    A user who comments anonymously on a public post is notifying
    anonymously — the notification masks them.

    The `post.is_anonymous` flag controls how the FEED renders the
    post, but it does not control how the notification about a
    comment on that post renders the commenter.
    """
    return create_notification(
        user=post.author,
        actor=comment.author,
        type='comment',
        title='New comment on your post',
        body=(comment.content or '')[:120],
        link=f'/posts/{post.id}/',
        target_is_anonymous=comment.is_anonymous,   # ← FIXED
    )


def notify_reply(*, parent_comment, reply) -> Notification | None:
    """
    A reply was added to a comment.
    Recipient: parent comment's author.
    Actor: reply author.

    ANONYMITY: Uses the REPLY'S is_anonymous.
    """
    return create_notification(
        user=parent_comment.author,
        actor=reply.author,
        type='comment',
        title='New reply to your comment',
        body=(reply.content or '')[:120],
        link=f'/posts/{parent_comment.post_id}/',
        target_is_anonymous=reply.is_anonymous,   # ← FIXED
    )


def notify_reaction(*, post, reactor, reaction_type: str) -> Notification | None:
    """
    Someone reacted to a post (love or me_too).

    Recipient: post's author.
    Actor: reactor.

    ANONYMITY NOTE:
      Reactions have no anonymity flag of their own — they are
      inhererently anonymous (a reaction is just a count, no identity
      attached in the UI). For notifications, use the POST'S
      anonymity:
        - Anonymous post → "Someone sent love" (don't reveal reactor)
        - Public post → the reactor's public profile can be shown

      This matches user expectation: reacting to an anonymous post
      does not make you "known" to the author.
    """
    type_label = 'love' if reaction_type == 'love' else '"me too"'
    return create_notification(
        user=post.author,
        actor=reactor,
        type='reaction',
        title=f'Someone sent {type_label} on your post',
        link=f'/posts/{post.id}/',
        target_is_anonymous=post.is_anonymous,
    )


def notify_letter(*, post, letter) -> Notification | None:
    """
    An anonymous letter arrived.

    Recipient: post's author.
    Actor: letter sender.

    ANONYMITY: Uses `letter.is_sender_anonymous`.
    """
    return create_notification(
        user=post.author,
        actor=letter.sender,
        type='letter',
        title='You received a new letter',
        body=(letter.content or '')[:120],
        link=f'/letters/{letter.id}/',
        target_is_anonymous=letter.is_sender_anonymous,   # ← correct
    )


def notify_discussion_message(*, discussion, message, participant) -> Notification | None:
    """
    A new message was posted in a discussion.

    Recipient: a previous participant (one per call — call this for
    each participant who isn't the message author).
    Actor: message author.

    ANONYMITY: Uses `message.is_anonymous`.
    """
    return create_notification(
        user=participant,
        actor=message.author,
        type='discussion',
        title=f'New message in "{discussion.title[:60]}"',
        body=(message.content or '')[:120],
        link=f'/communities/discussions/{discussion.id}/',
        target_is_anonymous=message.is_anonymous,   # ← FIXED
    )


def notify_moderation_action(*, user, title: str, body: str = '', link: str = '') -> Notification | None:
    """
    A moderator took action on the user's content.
    Recipient: content author.
    Actor: system (None).

    Non-optional: the user always receives this in-app and via email.
    """
    return create_notification(
        user=user,
        actor=None,
        type='moderation',
        title=title,
        body=body,
        link=link,
        target_is_anonymous=False,
    )


def notify_system(*, user, title: str, body: str = '', link: str = '') -> Notification | None:
    """Platform announcement. Non-optional."""
    return create_notification(
        user=user,
        actor=None,
        type='system',
        title=title,
        body=body,
        link=link,
        target_is_anonymous=False,
    )

