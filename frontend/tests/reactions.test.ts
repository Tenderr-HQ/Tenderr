import assert from "node:assert/strict";
import test from "node:test";
import { applyReaction } from "../lib/reactions";

test("Love and Me Too toggle independently and reconcile without double counting", () => {
  const original = { love: 0, me_too: 3, mine: [] };
  const love = applyReaction(original, "love", true);
  const both = applyReaction(love, "me_too", true);
  assert.deepEqual(both, { love: 1, me_too: 4, mine: ["love", "me_too"] });
  assert.equal(applyReaction(both, "me_too", true), both);
  assert.deepEqual(applyReaction(both, "love", false), { love: 0, me_too: 4, mine: ["me_too"] });
  assert.deepEqual(applyReaction(love, "love", false), original);
});
