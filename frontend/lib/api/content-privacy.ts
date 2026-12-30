// Anonymous records cross a trust boundary. Only forward fields used by the
// post, comment, community, discussion and letter contracts.
const fields = new Set([
  "id", "content", "category", "intent", "allow_comments", "comments_count", "letters_count",
  "is_mine", "is_saved", "created_at", "updated_at", "post", "parent", "is_op",
  "replies_count", "can_reply", "can_remove", "community", "title", "media_url", "media_type",
  "is_admin_post", "is_pinned", "is_removed", "is_archived", "comments_disabled", "kind", "status",
  "can_delete", "can_moderate", "discussion", "is_read",
]);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function maskRecord(row: Record<string, unknown>, author: boolean, sender: boolean) {
  const clean: Record<string, unknown> = {};
  for (const key of fields) {
    const item = row[key];
    if (item === null || typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      clean[key] = item;
    }
  }
  const hidden = { type: "anonymous", display: "Anonymous", clickable: false, username: null, avatar_url: null };
  if (author) Object.assign(clean, { is_anonymous: true, author_info: hidden });
  if (sender) Object.assign(clean, { is_sender_anonymous: true, sender_info: hidden });
  if (record(row.post_preview)) {
    const { id, snippet } = row.post_preview;
    clean.post_preview = { id: typeof id === "string" ? id : null, snippet: typeof snippet === "string" ? snippet : "" };
  }
  if (record(row.reactions)) {
    const { love, me_too, mine } = row.reactions;
    clean.reactions = {
      love: typeof love === "number" ? love : 0,
      me_too: typeof me_too === "number" ? me_too : 0,
      mine: Array.isArray(mine) ? mine.filter(type => type === "love" || type === "me_too") : [],
    };
  }
  for (const key of ["comments", "replies"]) {
    if (Array.isArray(row[key])) clean[key] = row[key].map(maskContent);
  }
  return clean;
}

export function maskContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskContent);
  if (!record(value)) return value;
  const author = value.is_anonymous === true || (record(value.author_info) && value.author_info.type === "anonymous");
  const sender = value.is_sender_anonymous === true || (record(value.sender_info) && value.sender_info.type === "anonymous");
  if (author || sender) return maskRecord(value, author, sender);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskContent(item)]));
}
