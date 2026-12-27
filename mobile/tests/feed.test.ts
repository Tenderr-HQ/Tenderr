import { test } from "node:test";
import assert from "node:assert/strict";
import { createFeed, react, mask } from "../src/feed/store";
import { maskedEmail } from "../src/auth/validation";
import type { PostDto } from "../src/api/types";
const post: PostDto = {
  id: "a",
  content: "test",
  category: "family",
  intent: "talk",
  is_anonymous: false,
  is_mine: false,
  allow_comments: true,
  is_saved: false,
  created_at: "",
  updated_at: "",
  letters_count: 0,
  comments_count: 0,
  author_info: {
    type: "public",
    username: "River",
    avatar_url: "https://example.invalid/avatar",
    clickable: true,
    display: "River",
  },
  reactions: { love: 0, me_too: 0, mine: [] },
};
test("mask even contradictory server identity fields", () => {
  for (const a of [
    mask(post.author_info, true),
    mask({ ...post.author_info, type: "private" }, false),
  ]) {
    assert.equal(a.username, null);
    assert.equal(a.avatar_url, null);
    assert.equal(a.display, "");
    assert.equal(a.clickable, false);
  }
  assert.equal(maskedEmail("viewer@example.org"), "v***@e***.org");
});
test("optimistic changes lock per post and revert on failure", async () => {
  const feed = createFeed();
  feed.merge([post], 0);
  const like = (p: PostDto) => react(p, "love", true);
  const pending = feed.mutate("a", like, async () => {
    throw Error("offline");
  });
  assert.equal(feed.get("a")?.reactions.love, 1);
  const duplicate = feed.mutate("a", like, async () => assert.fail());
  await assert.rejects(pending);
  await duplicate;
  assert.deepEqual(feed.get("a"), post);
});
test("stale pagination cannot undo server results, blocking or deletion", async () => {
  const feed = createFeed();
  feed.merge([post], 0);
  await feed.mutate(
    "a",
    (p) => p,
    async (p) => react(react(p, "love", true), "me_too", true),
  );
  feed.merge([post], 0);
  assert.deepEqual(feed.get("a")?.reactions.mine, ["love", "me_too"]);
  feed.block("river");
  feed.merge([post], feed.revision());
  assert.equal(feed.get("a"), undefined);
  const other = createFeed();
  other.merge([post], 0);
  assert.deepEqual(other.get("a"), post);
  other.remove("a");
  other.merge([post], 0);
  assert.equal(other.get("a"), undefined);
});

test("approved comment totals survive older pages and publication signals are viewer scoped", () => {
  const feed = createFeed();
  const start = feed.revision();
  feed.merge([post], start);
  feed.reconcileComments(post.id, 2);
  feed.merge([post], start);
  assert.equal(feed.get(post.id)?.comments_count, 2);
  feed.published();
  assert.equal(feed.publications(), 1);
  assert.equal(createFeed().publications(), 0);
});
