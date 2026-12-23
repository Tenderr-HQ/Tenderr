import type { NotificationDto } from "./types";

// Older comment events may carry the post's anonymity flag. Keep these
// masked until historical rows and the deployed producer are verified.
export function protectNotification(row: NotificationDto): NotificationDto {
  if (row.type !== "comment" && row.type !== "letter" &&
      row.target_is_anonymous === false && row.actor_info &&
      row.actor_info.type !== "anonymous") return row;

  const route = {
    comment: /^\/posts?\/[\w-]+\/?$/,
    reaction: /^\/posts?\/[\w-]+\/?$/,
    discussion: /^\/communities\/discussions\/[\w-]+\/?$/,
    letter: /^\/letters\/[\w-]+\/?$/,
    moderation: null,
    system: null,
  }[row.type];
  const safeTitle = row.type === "comment" &&
    ["New reply to your comment", "New comment on your post"].includes(row.masked_title);
  return {
    id: row.id, type: row.type, created_at: row.created_at, is_read: row.is_read,
    target_is_anonymous: true,
    actor_info: { type: "anonymous", display: "Anonymous", clickable: false, username: null, avatar_url: null },
    masked_title: safeTitle ? row.masked_title : "",
    body: "",
    link: route?.test(row.link) ? row.link : "",
  };
}
