// Run after next build. No mutation requests leave the browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3534";
const browser = await chromium.launch({ channel: "chrome" });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3534"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "overlay_test" }, windowsHide: true, stdio: "ignore"
});
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.context().addCookies([{ name: "overlay_test", value: "fixture", url: origin }]);
await page.addInitScript(() => sessionStorage.setItem("ornder-initial-splash-completed", "true"));
const now = new Date().toISOString();
const author = { type: "public", display: "River", username: "river", clickable: true };
const community = { id: "c", slug: "garden", name: "Garden", is_member: true, viewer_role: "admin", admins: [] };
const post = { id: "p", author_info: author, content: "A moment outdoors", created_at: now, category: "mental_health",
  intent: "advice", is_anonymous: false, is_mine: false, allow_comments: true, comments_count: 2, reactions: { mine: [] } };
const comment = { ...post, id: "root", parent: null, can_remove: true, replies_count: 1 };
const list = results => ({ count: results.length, results, next: null, previous: null });
const records = Array.from({ length: 12 }, (_, i) => ({ id: String(i), content_type: "post", object_id: String(i),
  severity: "medium", score: null, source: "manual", reason: "spam", created_at: now }));
const fixtures = {
  "accounts/me": { id: "viewer", username: "reader", is_staff: true, is_email_verified: true },
  "settings/data-storage": { delete_scheduled_at: null, export_requested_at: null },
  "moderation/queue/flags": list(records),
  "moderation/queue/reports": list(records),
  posts: list(records.map(({ id }) => ({ ...post, id }))),
  communities: list([community]),
  "communities/hub": { random_posts: [], suggested_communities: [], trending_articles: [] },
  "communities/garden": community,
  "communities/posts/p": { ...post, community: "c", kind: "post", status: "approved" },
  "communities/posts/p/comments": list([comment, { ...comment, id: "reply", parent: "root", replies_count: 0 }]),
  "communities/discussions/thread": { id: "thread", community: "c", title: "Discussion", description: "Discussion", message_count: 1, is_sensitive: false, admin_info: author,
    is_active: true, status: "open", seconds_remaining: 3600, created_at: now, close_at: new Date(Date.now()+3600000).toISOString() },
  "communities/discussions/thread/messages": list([comment])
};
await page.route("**/*", route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== origin || request.method() !== "GET") return route.abort();
  if (!url.pathname.startsWith("/api/")) return route.continue();
  const path = url.pathname.replace("/api/proxy/", "").replace(/\/$/, "");
  const data = /^posts\/\d+\/comments$/.test(path) ? list([comment]) : fixtures[path];
  return route.fulfill({ json: data ?? list([]), headers: { "x-ornder-access-for": "1800" } });
});
const button = name => page.getByRole("button", { name, exact: true });
const go = async path => {
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  await delay(700);
};
async function check(trigger, menuItem, info = false) {
  await trigger.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await trigger.click();
  const y = await page.evaluate(() => scrollY);
  if (menuItem) await page.getByRole("menuitem", { name: menuItem }).click();
  const dialog = page.locator('dialog:modal,[role="dialog"]:not([aria-label="Post comments"]):visible,[role="alertdialog"]:visible').last();
  await dialog.waitFor();
  await delay(120);
  const { width, height } = page.viewportSize();
  const box = await dialog.boundingBox();
  const title = await dialog.locator("h2,h3").first().innerText();
  console.log(width, title, box);
  assert(await dialog.evaluate(el => el.contains(document.activeElement)), title);
  if (!info) {
    assert(Math.abs(box.x + box.width/2 - width/2) < 1);
    assert(Math.abs(box.y + box.height/2 - height/2) < 1);
    assert(box.height <= height);
    await page.mouse.move(2, 2);
    await page.mouse.wheel(0, 500);
    await delay(100);
    assert.equal(await page.evaluate(() => scrollY), y);
    await page.keyboard.press("Shift+Tab");
    assert(await dialog.evaluate(el => el.contains(document.activeElement)), title);
  } else {
    assert.deepEqual(await dialog.locator("dt").allTextContents(), ["Topic", "Intent", "Posted"]);
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await delay(100);
  assert.equal(await page.evaluate(() => scrollY), y);
  assert(await trigger.evaluate(el => el === document.activeElement), title);
}
try {
  for (let i=0; i<80 && !await fetch(origin).catch(() => null); i++) await delay(200);
  for (const [width,height] of [[1280,620],[390,560]]) {
    await page.setViewportSize({ width, height });
    await go("/home");
    const more = button("More post actions").nth(5);
    await check(more, "Post information", true);
    await check(more, "Report post");
    await check(button("Send a private letter").nth(5));
    await button("Open comments").nth(5).click();
    await check(button("Report comment").first());
    await go("/settings/data-storage");
    await check(button("Schedule account deletion"));
    await go("/moderator/queue");
    await check(button("Remove").nth(6));
    await check(button("Flag").last());
    await go("/moderator/content/post/1");
    await check(button("Approve"));
    await check(button("Remove"));
    await go("/communities/posts/p?community=garden&kind=post");
    for (const index of [0,1]) {
      const summary = page.getByLabel("Comment actions").nth(index);
      await summary.click();
      await check(summary.locator("..").getByRole("button"));
      await summary.click();
    }
    await go("/communities/discussions/thread");
    await check(button("Report message"));
    await page.getByLabel("Discussion message actions").first().click();
    await check(button("Remove message"));
  }
  assert.deepEqual(errors, []);
  console.log("PASS overlay interactions");
} catch (error) {
  console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-320));
  throw error;
} finally {
  await browser.close();
  server.kill();
}
