// Run after next build. No mutation requests leave the browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3567";
const browser = await chromium.launch({ channel: "chrome" });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3567"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "acceptance_test" }, windowsHide: true, stdio: "ignore"
});
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.context().addCookies([{ name: "acceptance_test", value: "fixture", url: origin }]);
await page.addInitScript(() => sessionStorage.setItem("ornder-initial-splash-completed", "true"));
const now = new Date().toISOString();
const author = { type: "public", display: "River", username: "river", clickable: true };
const community = { id: "c", slug: "garden", name: "Garden", is_member: true, viewer_role: "member", admins: [] };
const post = { id: "p", author_info: author, content: "A moment outdoors", created_at: now, category: "mental_health",
  intent: "advice", is_anonymous: false, is_mine: false, allow_comments: true, comments_count: 2, reactions: { mine: [] } };
const comment = { ...post, id: "root", parent: null, can_remove: true, replies_count: 1 };
const list = results => ({ count: results.length, results, next: null, previous: null });
const parent={...comment,is_mine:true,is_anonymous:true,can_reply:true};
const reply={...parent,id:"child",parent:"root",content:"Child reply",replies_count:0};
const writes=[];
let rejected=403, reads=0, ended=false;
await page.route("**/*", async route=>{
  const request=route.request();
  const url=new URL(request.url());
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.replace("/api/proxy/","").replace(/\/$/,"");
  const send=json=>route.fulfill({json,headers:{"x-ornder-access-for":"1800"}});
  if(request.method()!=="GET"){
    writes.push([request.method(),path]);
    if(path==="/api/auth/logout-all" || path==="/api/auth/logout") return send({localLogout:true});
    await delay(180);
    if(rejected) return route.fulfill({status:rejected,headers:{"retry-after":"1"},json:{}});
    if(path==="accounts/me/sessions/device") ended=true;
    return route.fulfill({status:204});
  }
  if(path==="accounts/me/sessions"){
    reads++;
    return send(list([{id:"device",device_type:"Laptop",created_at:now,is_active:true,ended_at:ended?now:null},
      {id:"self",device_type:"Tablet",created_at:now,is_current:true,is_active:true}]));
  }
  const fixtures={
    "accounts/me":{id:"reader",username:"reader",is_email_verified:true},
    posts:list([post]), "posts/p":post, "posts/p/comments":list([parent]),"posts/comments/root/replies":list([reply]),
    "communities/hub":{random_posts:[],suggested_communities:[],trending_articles:[]},
    "communities/garden":community,"communities/posts/p":{...post,community:"c",kind:"post",status:"approved"},
    "communities/posts/p/comments":list([parent,reply]),
    "accounts/blocks":list([{id:"b",blocked:{username:"blocked",is_private:true,bio:null}}])
  };
  return send(fixtures[path]??list([]));
});
const button=name=>page.getByRole("button",{name,exact:true}).first();
const dialog=page.getByRole("dialog").last();
const go=path=>page.goto(origin+path,{waitUntil:"domcontentloaded"});
async function submit(action){
  await button(action).click();
  await dialog.getByRole("button",{name:action,exact:true}).evaluate(el=>{el.click();el.click();});
  await dialog.waitFor({state:"hidden"});
}
try {
  for(let i=0;i<80&&!await fetch(origin).catch(()=>null);i++) await delay(200);
  await go("/home");
  await button("Open comments").click();
  await button("View 1 reply").click();
  await button("Delete reply").click();
  await page.keyboard.press("Escape");
  assert.equal(writes.length,0);
  assert(await button("Delete reply").evaluate(el=>el===document.activeElement));
  await button("Delete reply").click();
  for(const [status,message] of [[403,"permission"],[404,"no longer"],[503,"Could not confirm"],[429,"Too many requests"]]){
    rejected=status;
    await dialog.getByText("Delete reply",{exact:true}).click();
    await dialog.getByText(new RegExp(message)).waitFor();
    assert(await page.getByText("Child reply").first().isVisible());
  }
  await delay(1200);
  rejected=0;
  await dialog.getByText("Delete reply",{exact:true}).click();
  await dialog.waitFor({state:"hidden"});
  assert.equal(await page.getByText("Child reply").count(),0);
  assert.match(await button("Open comments").innerText(),/^1 comments/);
  await submit("Delete comment");
  await page.getByText("No comments yet").first().waitFor();
  assert.deepEqual(writes.slice(-2),[["DELETE","posts/comments/child"],["DELETE","posts/comments/root"]]);
  assert.equal(writes.length,6);
  assert.match(await button("Open comments").innerText(),/^0 comments/);
  console.log("PASS ordinary reply, parent, cancellation, denial, failure, double submission");
  await go("/post/p");
  await button("View 1 reply").click();
  await submit("Delete reply");
  await submit("Delete comment");
  await page.getByText("No comments yet. Be the first to join the conversation.").waitFor();
  await go("/communities/posts/p?community=garden&kind=post");
  await page.getByLabel("Comment actions").nth(1).click();
  await submit("Delete reply");
  await page.getByLabel("Comment actions").first().click();
  await submit("Delete comment");
  assert.deepEqual(writes.slice(-2),[["DELETE","communities/posts/comments/child/delete"],["DELETE","communities/posts/comments/root/delete"]]);
  console.log("PASS community author controls");
  await go("/settings/active-sessions");
  await page.getByText("(this device)").waitFor();
  for(const width of [320,360,375,390,414,430,768,1024,1440]){
    await page.setViewportSize({width,height:740});
    for(const theme of ["light","dark"]){
      await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
      await button("Revoke session").click();
      const box=await dialog.boundingBox();
      assert(box && box.x>=0 && box.x+box.width<=width+1 && box.y>=0 && box.y+box.height<=740);
      await dialog.getByText("Cancel").click();
    }
  }
  const before=reads;
  await submit("Revoke session");
  await page.getByText("(ended)").waitFor();
  assert.equal(reads,before+1);
  assert.deepEqual(writes.at(-1),["DELETE","accounts/me/sessions/device"]);
  await submit("Revoke session");
  await page.waitForURL(origin+"/login");
  assert.deepEqual(writes.slice(-2),[["DELETE","accounts/me/sessions/self"],["POST","/api/auth/logout"]]);
  await go("/settings/account-security");
  await submit("Log out of all devices");
  await page.waitForURL(origin+"/login");
  assert.deepEqual(writes.at(-1),["POST","/api/auth/logout-all"]);
  assert.deepEqual(errors,[]);
  console.log("PASS 18 session dialog layouts, list refresh, logout-all redirect");
} finally {
  await browser.close();
  server.kill();
}
