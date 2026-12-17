import type { AuthorInfo, NotificationDto } from "../api/types";
export function publicName(author?: AuthorInfo, masked = false) {
  if (
    masked ||
    author?.type !== "public" ||
    !author.clickable ||
    !author.username
  )
    return;
  return author.username.toLowerCase();
}
export function notificationAuthor(row: NotificationDto) {
  if (
    row.target_is_anonymous !== false ||
    !["reaction", "discussion"].includes(row.type)
  )
    return;
  if (row.actor_info?.type === "public" && publicName(row.actor_info))
    return row.actor_info;
}
