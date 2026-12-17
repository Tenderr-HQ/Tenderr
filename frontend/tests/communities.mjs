// Run after next build. All writes are intercepted in an isolated browser context.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3487";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3487"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "community_test" }, windowsHide: true,
});
const browser = await chromium.launch({ channel: "chrome" }).catch(error => { server.kill(); throw error; });
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.context().addCookies([{ name: "community_test", value: "fixture", url: origin }]);
const now = new Date().toISOString();
const author = { type: "public", username: "hidden", display: "Hidden identity", clickable: true, avatar_url: null };
const user = { id: "u", username: "river", display_name: "River", avatar_url: null };
const member = { id: 1, user, role: "member", warning_count: 1, joined_at: now, is_suspended: false };
const stats = { member_count: 25, moderator_count: 1, admin_count: 1, suspended_members: 2, approved_posts: 12, pending_posts: 2, rejected_posts: 1 };
const post = { id: "p", community: "c", content: "First line\nSecond line", author_info: author, is_anonymous: true,
  kind: "post", status: "approved", comments_count: 2, created_at: now, can_delete: false };
const article = { ...post, id: "a", kind: "article", title: "A test article", content: '<h2>Safe text</h2><script>window.unsafe=1</script><img src=x onerror="window.unsafe=1"><a href="javascript:alert(1)">link</a>' };
const comment = { id: "root", content: "Parent text", is_anonymous: true, author_info: author, created_at: now, parent: null, can_reply: true, can_remove: true };
const list = (results, next = null) => ({ results, count: results.length, next, previous: null });
let hubFailure = false, role = null, suspended = false, fail = 0, joined = false, hubCalls = 0;
const writes = [];
const discussion = { id: "thread", community: "c", title: "Group chat", message_count: 1, description: "Discussion", is_sensitive: false, status: "open", is_active: true, seconds_remaining: 4500, created_at: now, close_at: new Date(Date.now()+4500000).toISOString(), admin_info: { ...author, display: "Host" } };
await page.route("**/api/**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  const reply = (json, status = 200) => route.fulfill({ status, json });
  url.pathname = url.pathname.replace(/\/?$/, "/");
  const path = url.pathname.split("/api/proxy/communities/")[1];
  if (url.pathname.endsWith("/accounts/profile/river/")) return reply(user);
  if (url.pathname.endsWith("/accounts/me/stand-with/")) return reply(list([{target:user}]));
  if (path === undefined) return reply(url.pathname.endsWith("/accounts/me/") ? { ...user, id: "viewer", username:"viewer", is_email_verified: true } : list([]));
  const community = { id: "c", slug: "garden", name: "Garden", is_member: joined || !!role, viewer_role: role, viewer_is_suspended: suspended, member_count: 25, post_count: 4, admins: [], website_url: "https://example.org" };
  const pending = { ...post, status: "pending", id: "pending", content: "Private review", can_moderate: true };
  if (request.method() !== "GET") {
    const body = request.postData() ?? "";
    writes.push({ path, body });
    if (fail) return reply({ detail: "Already has the maximum of 10 moderators." }, fail);
    if (path === "discussions/thread/messages/create/") return reply({ ...comment, id:"sent", ...JSON.parse(body) });
    if (path === "garden/discussions/create/") return reply(discussion);
    if (path === "garden/leave/") { joined = false; return reply({ left:true }); }
    if (path === "garden/join/") { await delay(180); joined = true; return reply({ joined }); }
    if (path === "garden/posts/create/") return reply({ ...(body.includes("article") ? article : post), status: role === "member" ? "pending" : "approved" });
    if (path.endsWith("/comments/create/")) return reply({ ...comment, id: "new" + writes.length, created_at:new Date().toISOString(), ...JSON.parse(body) });
    if (path.endsWith("/approve/") || path.endsWith("/reject/")) return reply({ ...pending, status: path.endsWith("/approve/") ? "approved" : "rejected" });
    if (path.endsWith("/pin/")) return reply({ ...post, can_delete: true, is_pinned: true });
    if (path.endsWith("/warn/")) return reply({ warning_count: 2, is_suspended: false });
    if (path.endsWith("/assign/")) return reply({ ...member, role: path.includes("/admins/") ? "admin" : "moderator" });
    return route.fulfill({ status: 204 });
  }
  if (!path) return reply(list([community]));
  if (path === "garden/") return reply(community);
  if (path === "hub/") {
    hubCalls++;
    if (hubFailure) return reply({},500);
    return reply({ random_posts: joined ? [] : [post, pending], suggested_communities: joined ? [] : [community], trending_articles: [article] });
  }
  if (path === "garden/posts/") return reply(list(url.searchParams.get("kind") === "post" ? [{ ...post, can_delete: role === "admin" }, pending, { ...pending, id: "r", status: "rejected", content: "Rejected content" }] : [article]));
  if (path === "posts/p/") return reply({},404);
  if (path === "posts/public/") return reply({ ...post, id:"public", is_anonymous:false, author_info:{ ...author, display:"River", username:"river" } });
  if (path === "posts/a/") return reply(article);
  if (path === "posts/pending/") return reply(pending);
  if (path.endsWith("/comments/")) return reply(url.search ? list([{ ...comment, content: "Next page", id: "second" }]) : list([comment], "/api/communities/" + path + "?page=2"));
  if (path.endsWith("/analytics/")) return reply(stats);
  if (path.endsWith("/manage/members/")) return reply(url.search ? list([{ ...member, id: 2, role: "moderator", user: { ...user, username: "sky", id: "m" } }]) : list([member], "/api/communities/" + path + "?page=2"));
  if (path.endsWith("/warnings/")) return reply(list([{ id: "w", reason: "Warning history entry", issued_by_name: "Moderator", created_at: now }]));
  if (path === "discussions/thread/") return reply(discussion);
  if (path === "discussions/thread/messages/") return reply(list(role === "admin" ? [
    {...comment,is_anonymous:false,author_info:{...author,username:"river",display:"River"}}
  ] : [comment]));
  return reply({},404);
});
const go = async path => page.goto(origin + "/communities" + path, { waitUntil: "domcontentloaded" });
const button = name => page.getByRole("button", { name, exact: true });
const see = text => page.getByText(text, { exact: true }).first().waitFor();
const absent = async text => assert.equal(await page.getByText(text, { exact: true }).count(), 0, text);
const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
const dialog = page.getByRole("dialog");
const confirm = async name => dialog.getByRole("button", { name, exact: true }).click();
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Local test server failed");
    if (await fetch(origin + "/communities").catch(() => null)) break;
    await delay(250);
  }
  await go("");
  await see("Discover");
  const colors = await page.evaluate(() => {
    const target = document.querySelector("article.bg-surface");
    return ["light","dark"].map(theme => {
      document.documentElement.dataset.theme = theme;
      return getComputedStyle(target).getPropertyValue("--surface");
    });
  });
  assert.notEqual(colors[0],colors[1]);
  assert.deepEqual(await page.locator("section[aria-labelledby] h2").allTextContents(), ["Discover", "Suggested communities", "Trending articles"]);
  await absent("Private review");
  await fits();
  // Both ExplorePanel and the community page can load the hub on mount.
  const initialHubCalls = hubCalls;
  assert(initialHubCalls >= 1 && initialHubCalls <= 2);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await delay(100);
  assert.equal(hubCalls, initialHubCalls);
  const refreshed = page.waitForResponse(res => res.url().endsWith("/communities/hub"));
  await page.locator("main").last().evaluate(node => {
    const touch = y => new Touch({ identifier: 1, target: node, clientX: 90, clientY: y });
    node.dispatchEvent(new TouchEvent("touchstart", { bubbles:true, touches:[touch(10)] }));
    node.dispatchEvent(new TouchEvent("touchend", { bubbles:true, changedTouches:[touch(155)] }));
  });
  await refreshed;
  await see("Discover");
  fail = 403;
  await button("Join").click();
  await see("You don't have permission.");
  assert(await button("Join").isEnabled());
  fail = 0;
  const afterJoin = page.waitForResponse(res => res.url().endsWith("/communities/hub"));
  await button("Join").click();
  await see("Joined");
  await (await afterJoin).finished();
  await see("Community joined.");
  await see("No suggested communities right now.");
  console.log("PASS hub, mobile, optimistic join, rollback and empty state");
  hubFailure = true;
  await page.evaluate(() => window.dispatchEvent(new Event("community-membership")));
  await see("Unable to complete this request. Please try again.");
  hubFailure = false;
  await button("Try again").first().click();
  await see("Discover");
  await go("/garden");
  await button("Leave").click();
  await confirm("Leave community");
  await button("Join").waitFor();
  assert.equal(joined,false);
  await see("You left the community.");
  await go("/garden");
  await see("Open post");
  await absent("Private review");
  await absent("Rejected content");
  await absent("Create post");
  await absent("Manage");
  await absent("Hidden identity");
  assert.equal(await page.locator("a[target=_blank][aria-label=Website]").count(), 1);
  await button("Articles").click();
  await see("A test article");
  await go("/posts/pending?community=garden&kind=post");
  await page.locator("[data-sonner-toast][data-type=error]").first().waitFor();
  await absent("Private review");
  console.log("PASS non-member, tabs, visibility and direct-link guard");
  role = "member";
  await go("/garden/posts/create");
  await page.waitForURL(origin + "/communities/garden/create?kind=post");
  const anonymous = page.getByLabel("Publish anonymously");
  await anonymous.waitFor();
  assert(await anonymous.isChecked());
  assert.equal(await page.getByLabel("Title",{exact:true}).count(),0);
  assert.equal(await page.locator("textarea").getAttribute("maxlength"),"2000");
  await page.locator('input[type="file"]').setInputFiles({name:"test.mp4",mimeType:"video/mp4",buffer:Buffer.from("fixture")});
  await see("Attaching media makes your identity public.");
  assert(await anonymous.isDisabled());
  await button("Remove attachment").click();
  assert(await anonymous.isChecked());
  await page.locator("textarea").fill("Member post");
  await button("Submit for review").click();
  await page.getByText(/under review/).first().waitFor();
  assert.match(writes.at(-1).body,/name="is_anonymous"\s+true/);
  assert.doesNotMatch(writes.at(-1).body,/name="title"/);
  await go("/posts/p?community=garden&kind=post");
  await see("Parent text");
  await absent("Warn author");
  await page.locator("textarea").fill("Anonymous top-level");
  await button("Post comment").click();
  await page.locator("article").getByText("Anonymous top-level", { exact:true }).waitFor();
  assert.equal(JSON.parse(writes.at(-1).body).is_anonymous,true);
  await button("Reply").first().click();
  await page.locator("textarea").fill("Child text");
  await button("Send reply").click();
  await page.locator("article").getByText("Child text", { exact:true }).waitFor();
  assert.equal(await button("Reply").count(),2);
  assert.equal(JSON.parse(writes.at(-1).body).parent,"root");
  await button("Load more comments").click();
  await see("Next page");
  await absent("Hidden identity");
  await fits();
  await go("/posts/a?community=garden&kind=article");
  await see("Safe text");
  assert.equal(await page.locator("article [onerror], article script, article a[href^='javascript:']").count(),0);
  assert.equal(await page.evaluate(()=>window.unsafe), undefined);
  console.log("PASS post multipart, fallback, replies, pagination, masking and XSS");
  suspended = true;
  await go("/garden/create");
  await see("Posting is unavailable while your membership is suspended.");
  await go("/posts/a?community=garden");
  await see("Commenting is unavailable during suspension.");
  await absent("Reply");
  suspended = false;
  role = "moderator";
  await go("/posts/public?community=garden");
  await page.locator("[data-post-header] [data-unity-badge]").first().waitFor();
  await button("Warn author").click();
  await see("3 warnings within 7 days results in automatic suspension.");
  await dialog.locator("textarea").fill("Rule violation");
  await confirm("Issue warning");
  await dialog.waitFor({state:"hidden"});
  assert.equal(writes.at(-1).path,"garden/members/u/warn/");
  await go("/garden/manage");
  await page.waitForURL(origin + "/communities/garden");
  await see("Pending review");
  await absent("Manage");
  await button("More post actions").first().click();
  await absent("Pin");
  await absent("Delete");
  await button("More post actions").first().click();
  await page.getByLabel("Pending review").check();
  await button("Reject").click();
  assert(await dialog.getByRole("button",{name:"Reject"}).isDisabled());
  await dialog.locator("textarea").fill("Reason");
  await confirm("Reject");
  await button("Reject").waitFor({state:"hidden"});
  assert.equal(JSON.parse(writes.at(-1).body).reason,"Reason");
  await go("/garden");
  // Optimistic removal can precede receipt of the moderation request.
  await Promise.all([
    page.waitForResponse(response => response.url().split("?")[0].replace(/\/$/, "").endsWith("/posts/pending/approve") && response.ok()),
    button("Approve").click(),
  ]);
  await button("Approve").waitFor({state:"hidden"});
  assert.match(writes.at(-1).path,/approve\/$/);
  await go("/garden/create?kind=article");
  await page.getByLabel("Title",{exact:true}).fill("Long read");
  await absent("Publish anonymously");
  assert.equal(await page.getByLabel("Title",{exact:true}).getAttribute("maxlength"),"300");
  for (const tool of ["Heading","Italic","Bullet list","Link"]) assert(await button(tool).isEnabled());
  await page.locator('input[type="file"]').setInputFiles({name:"cover.png",mimeType:"image/png",buffer:Buffer.from("fixture")});
  await button("Bold").click();
  await page.locator("[contenteditable=true]").first().pressSequentially("My article");
  await button("Publish article").click();
  await see("Article published.");
  assert.match(writes.at(-1).body,/name="media"; filename="cover.png"/);
  assert.match(writes.at(-1).body,/<strong>My article<\/strong>/);
  assert.match(writes.at(-1).body,/name="is_anonymous"\s+false/);
  console.log("PASS suspended member, moderator permissions, review and Tiptap");

  for (const [path,label,action] of [["/posts/a?community=garden","Comment actions","Remove"],["/discussions/thread","Discussion message actions","Remove message"]]) {
    await go(path);
    await page.getByLabel(label).first().click();
    await button(action).first().click();
    await dialog.locator("textarea").fill("Spam");
    await dialog.locator("button").last().click();
    await dialog.waitFor({state:"hidden"});
    assert.equal(JSON.parse(writes.at(-1).body).reason,"Spam");
    await absent("Hidden identity");
  }
  console.log("PASS comment and discussion moderation");
  role = "admin";
  await go("/garden");
  await button("More post actions").first().click();
  await page.getByRole("menuitem",{name:"Pin"}).click();
  await confirm("Pin");
  await see("Pinned");
  await button("More post actions").first().click();
  await page.getByRole("menuitem",{name:"Delete"}).click();
  await button("Delete").click();
  await page.locator("[data-sonner-toast]").getByText("Post deleted.", {exact:true}).waitFor();
  assert.equal(writes.at(-1).path, "garden/posts/p/delete/");
  await go("/garden/discussions/create");
  await page.getByLabel("Discussion title").fill("Timed topic");
  await page.getByLabel("Topic prompt").fill("Please share your thoughts");
  await button("Create discussion").click();
  await page.waitForURL(origin + "/communities/discussions/thread");
  assert(Date.parse(JSON.parse(writes.at(-1).body).close_at) > Date.now());
  console.log("PASS admin pin, delete and timed discussion creation");
  await page.locator("article [data-unity-badge] svg[width='14']").first().waitFor();
  await page.getByLabel("Add to the conversation").fill("Message");
  await button("Send message").click();
  await page.waitForFunction(() => document.querySelector("#discussion-message")?.value === "");
  assert.equal(JSON.parse(writes.at(-1).body).is_anonymous,true);
  await go("/garden/manage");
  await see("Suspended members");
  await go("/garden/manage/analytics");
  await see("Suspended members");
  assert.equal(await page.locator("dt").count(),7);
  await fits();
  await page.emulateMedia({colorScheme:"dark"});
  await go("/garden/manage/members");
  await button("Load more members").click();
  await see("@sky");
  await page.locator("li button").getByText("@river",{exact:true}).last().click();
  await see("Warning history entry");
  await page.locator("h3 [data-unity-badge]").first().waitFor();
  await button("Issue warning").click();
  await see("3 warnings within 7 days results in automatic suspension.");
  const warning = page.getByRole("dialog",{name:"Issue warning"});
  await warning.locator("textarea").fill("Repeated spam");
  for (const [code,message] of [[400,"Already has the maximum of 10 moderators."],[403,"You don't have permission."],[404,"Member not found."]]) {
    fail = code;
    await warning.getByRole("button",{name:"Issue warning"}).click();
    await warning.getByText(message).waitFor();
  }
  fail = 0;
  await warning.getByRole("button",{name:"Issue warning"}).click();
  await warning.waitFor({state:"hidden"});
  await fits();
  await page.setViewportSize({width:1440,height:950});
  for (const [action,path] of [["Suspend","members/u/suspend/"],["Unsuspend","members/u/unsuspend/"],["Assign admin","admins/assign/"],["Remove moderator role","moderators/remove/"],["Remove member","members/u/remove/"]]) {
    member.is_suspended = action === "Unsuspend";
    await go("/garden/manage/members");
    const demote = action === "Remove moderator role";
    if (demote) await button("Load more members").click();
    await page.getByLabel("Actions for " + (demote ? "sky" : "river")).click();
    await button(action).click();
    if (action === "Suspend") {
      await dialog.getByLabel("Duration in days").fill("3");
      await dialog.locator("textarea").fill("Repeated spam");
    }
    await confirm(action);
    await dialog.waitFor({state:"hidden"});
    assert.equal(writes.at(-1).path,"garden/" + path);
    if (action === "Suspend") assert.equal(JSON.parse(writes.at(-1).body).days,3);
  }
  stats.admin_count = 5;
  await go("/garden/manage/members");
  await page.getByLabel("Actions for river").click();
  assert(await button("Assign admin").isDisabled());
  console.log("PASS suspension, unsuspension, admin assignment, demotion, removal and admin cap");
  await go("/garden/manage/moderators");
  await see("@sky");
  await button("Assign moderator").first().click();
  await page.getByLabel("Search community members").fill("river");
  await button("River You stand with this person (@river)").click();
  await confirm("Assign moderator");
  await dialog.waitFor({state:"hidden"});
  assert.equal(writes.at(-1).path,"garden/moderators/assign/");
  stats.moderator_count = 10;
  await go("/garden/manage/moderators");
  await see("@sky");
  assert(await button("Assign moderator").first().isDisabled());
  await page.clock.setFixedTime(new Date(now));
  await go("/garden");
  const stamps = page.locator("article time[title]");
  await stamps.first().waitFor();
  assert.equal(await stamps.first().getAttribute("title"), now);
  assert.match(await stamps.first().innerText(), /Just now/);
  await page.clock.setFixedTime(new Date(Date.parse(now) + 60000));
  await page.waitForFunction(() => [...document.querySelectorAll("article time[title]")].every(el => el.textContent.endsWith("1m")));
  assert.equal(await stamps.count(), 3);
  await fits();
  for (const [days, label] of [[6,"6d"],[7,"1w"],[13,"1w"],[14,"2w"],[29,"4w"],[30,"1mo"],[364,"12mo"],[365,"1y"]]) {
    await page.clock.setFixedTime(new Date(Date.parse(now) + days * 86400000));
    await page.waitForFunction(expected => {
      const times = document.querySelectorAll("article time[title]");
      return times.length === 3 && [...times].every(el => el.textContent.endsWith(expected));
    }, label);
    assert.equal(await stamps.first().getAttribute("title"), now);
    assert.match(await stamps.first().innerText(), /\u00b7 /);
  }
  console.log("PASS shared clock, tooltip, separator and live minute through year rollovers");
  assert.deepEqual(errors,[]);
  console.log("PASS analytics, roster, warnings, errors, search, promotion and cap");
} catch (error) {
  console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-650), writes.at(-1)?.path);
  throw error;
} finally {
  await browser.close();
  server.kill();
}
