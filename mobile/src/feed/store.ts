import type { PostDto, ReactionType, AuthorInfo } from "../api/types";
import { publicName } from "../utils/identity";

export function mask(author: AuthorInfo, anonymous: boolean): AuthorInfo {
  if (publicName(author, anonymous)) return author;
  return {
    type: anonymous || author?.type === "anonymous" ? "anonymous" : "private",
    username: null,
    avatar_url: null,
    clickable: false,
    display: "",
  };
}
export function react(p: PostDto, type: ReactionType, on: boolean) {
  const r = p.reactions;
  if (r.mine.includes(type) === on) return p;
  return {
    ...p,
    reactions: {
      ...r,
      [type]: Math.max(0, r[type] + (on ? 1 : -1)),
      mine: on ? [...r.mine, type] : r.mine.filter((t) => t !== type),
    },
  };
}
export function createFeed() {
  const rows = new Map<string, PostDto>(),
    listeners = new Set<() => void>(),
    pending = new Set<string>(),
    removed = new Set<string>(),
    blocked = new Set<string>(),
    versions = new Map<string, number>();
  let revision = 0,
    publications = 0;
  function publish() {
    listeners.forEach((fn) => fn());
  }
  function remove(id: string) {
    removed.add(id);
    rows.delete(id);
    publish();
  }
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    get: (id: string) => rows.get(id),
    revision: () => revision,
    published: () => {
      publications++;
    },
    publications: () => publications,
    reconcileComments(id: string, count: number) {
      const post = rows.get(id);
      if (
        !post?.allow_comments ||
        pending.has(id) ||
        post.comments_count === count ||
        !Number.isSafeInteger(count) ||
        count < 0
      )
        return;
      rows.set(id, { ...post, comments_count: count });
      versions.set(id, ++revision);
      publish();
    },
    remove,
    blocked,
    block(name: string) {
      blocked.add(name);
      for (const [id, p] of rows)
        if (publicName(p.author_info) === name) remove(id);
    },
    merge(posts: PostDto[], start: number) {
      for (const p of posts) {
        const author_info = mask(p.author_info, p.is_anonymous !== false);
        const name = publicName(author_info);
        if (
          removed.has(p.id) ||
          pending.has(p.id) ||
          (versions.get(p.id) ?? 0) > start ||
          (name && blocked.has(name))
        )
          continue;
        rows.set(p.id, { ...p, author_info });
      }
      publish();
    },
    async mutate(
      id: string,
      optimistic: (p: PostDto) => PostDto,
      send: (p: PostDto) => Promise<PostDto>,
    ) {
      const original = rows.get(id);
      if (!original || pending.has(id)) return;
      pending.add(id);
      rows.set(id, optimistic(original));
      publish();
      try {
        const next = await send(original);
        if (!removed.has(id)) rows.set(id, next);
        return next;
      } catch (e) {
        if (!removed.has(id)) rows.set(id, original);
        throw e;
      } finally {
        versions.set(id, ++revision);
        pending.delete(id);
        publish();
      }
    },
  };
}
