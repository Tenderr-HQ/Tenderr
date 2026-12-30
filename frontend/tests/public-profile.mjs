// Production browser with controlled profile responses.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3496";
const browser = await chromium.launch({ channel: "chrome" });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3496"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "profile_test" }, windowsHide: true,
});
const page = await browser.newPage();
page.setDefaultTimeout(6000);
await page.context().addCookies([{name:"profile_test",value:"fixture",url:origin}]);
await page.addInitScript(() => sessionStorage.setItem("ornder-initial-splash-completed","true"));
await page.addInitScript(() => {
  window.profileFlashed = false;
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (/PRIVATE_CANARY/.test(node.textContent || "")) window.profileFlashed = true;
    }
  }).observe(document, {subtree:true, childList:true});
});
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const post = {
  id:"recent", content:"Forest recent", created_at:"2026-01-01T00:00:00Z",
  author_info:{type:"public",username:"forest",display:"Forest",clickable:true,is_verified_admin:true},
  category:"career",intent:"talk",allow_comments:true,is_anonymous:false,is_mine:false,
  reactions:{love:2,me_too:3,mine:[]},comments_count:4,is_saved:false
};
const older = {...post,id:"older",content:"Forest older",created_at:"2025-01-01T00:00:00Z"};
const excluded = [{is_anonymous:true},{author_info:{...post.author_info,type:"anonymous"}},
  {status:"pending"},{is_archived:true},{is_removed:true},{is_restricted:true},{status:"draft"},
  {author_info:{...post.author_info,username:"other"}}].map((row,i)=>({...post,...row,id:"hidden"+i,content:"Hidden"}));
const list = (results,next=null)=>({results,count:results.length,previous:null,next});
let requests=0, fail=false, hold=false, release, theme="light";
const details=[];
let restricted=false, privateAvatarRequests=0, ownLookups=0;
const hidden={username:"private",id:"private",display_name:"PRIVATE_CANARY",bio:"PRIVATE_CANARY",
  avatar_url:"/PRIVATE_CANARY.png",is_private:true,standing_with:true,companion_status:{id:1,status:"accepted"}};
await page.route("**/*", async route=>{
  const url=new URL(route.request().url());
  if(url.href.includes("PRIVATE_CANARY")) privateAvatarRequests++;
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.replace("/api/proxy/","").replace(/\/$/,"");
  const reply=(json,status=200)=>route.fulfill({json,status,headers:{"x-ornder-access-for":"1800"}});
  if(path==="accounts/me") return reply({id:"a",username:"river",display_name:"River",is_email_verified:true});
  if(path==="settings/appearance") return reply({theme,font_size:"medium"});
  if(path.startsWith("accounts/profile/")){
    const username=path.split("/")[2];
    if(path.endsWith("/posts")){
      requests++;
      if(username==="empty") return reply(list([]));
      assert.equal(username,"forest");
      if(hold) await new Promise(resolve=>{release=resolve;});
      if(fail) return reply({detail:"Unavailable"},500);
      if(url.searchParams.get("page")==="2") return reply(list([post,older,older]));
      return reply(list([...excluded,post],"?page=2"));
    }
    if(username==="river") ownLookups++;
    if(username==="missing") return reply({detail:"Not found"},404);
    if(username==="private" || (username==="forest" && restricted)) return reply({...hidden,username});
    if(username==="denied") return reply({detail:"Denied"},403);
    return reply({id:username,username,display_name:username,avatar_url:username==="forest"?"/ornderlogo.jpeg":null,is_private:username==="private",
      has_blocked_me:username==="blocked",blocked_by_me:username==="blocking",standing_with:false});
  }
  if(path==="posts/explore/search") return reply({
    users:list([hidden,{id:"empty",username:"empty",display_name:"Empty",is_private:false}]),posts:list([]),communities:list([])
  });
  if(path==="posts/mine") return reply(list([]));
  if(path==="posts") throw Error("Unexpected general feed read");
  if(path.startsWith("posts/")){
    if(path==="posts/letters/inbox") return reply(list([]));
    details.push(path);
    if(path==="posts/removed") return reply({detail:"Removed"},404);
    if(path==="posts/older") return reply(older);
    if(path==="posts/recent"){
      if(hold) await new Promise(resolve=>{release=resolve;});
      return fail ? reply({detail:"Unavailable"},500) : reply(post);
    }
    if(path==="posts/recent/save") return reply({saved:true});
    if(path==="posts/recent/react") return reply({toggled:true,type:route.request().postDataJSON().type});
  }
  return reply(list([]));
});
const visit=name=>page.goto(origin+"/user/"+name,{waitUntil:"domcontentloaded"});
const visible=text=>page.getByText(text,{exact:true}).first().waitFor();
try {
  for(let i=0;i<80;i++){
    if(await fetch(origin+"/home").catch(()=>null)) break;
    await delay(200);
  }
  for(const name of ["blocked","blocking","private","denied","missing"]){
    await visit(name);
    await visible("Profile not available");
    assert.equal(await page.locator('[aria-labelledby="profile-name"]').count(),0);
    assert.equal(await page.evaluate(()=>window.profileFlashed),false);
    assert.equal(await page.getByRole("link",{name:"Back to Home"}).getAttribute("href"),"/home");
  }
  assert.equal(requests,0);
  assert.equal(privateAvatarRequests,0);
  await visit("river");
  await page.waitForURL(origin+"/profile");
  assert.equal(ownLookups,0);
  const edit=page.getByRole("link",{name:"Edit profile",exact:true}).first();
  await edit.waitFor();
  assert(await edit.evaluate(el=>{
    const style=getComputedStyle(el);
    return style.color!==style.backgroundColor;
  }));
  const portrait=page.locator('[aria-labelledby="profile-name"] .ornder-profile-portrait');
  assert.equal(await portrait.textContent(),"");
  assert(await portrait.evaluate(el=>{
    const frame=el.getBoundingClientRect(), art=el.querySelector("svg").getBoundingClientRect();
    return frame.width>100 && Math.abs(frame.width-art.width)<1 && Math.abs(frame.height-art.height)<1;
  }));
  console.log("PASS missing, denied, private stub, no flash or post reads, owner redirect");
  await visit("empty");
  await visible("No public posts available.");
  fail=true;
  await visit("forest");
  await visible("Retry posts");
  assert.equal(await page.getByText("Forest recent").count(),0);
  fail=false;
  await page.getByText("Retry posts").click();
  await visible("Forest recent");
  await page.getByText("Check older posts").click();
  await visible("Forest older");
  assert.deepEqual(await page.locator('a:has-text("Open post")').evaluateAll(nodes=>nodes.map(n=>n.pathname)),["/post/recent","/post/older"]);
  assert.equal(await page.getByText("Hidden").count(),0);
  assert.equal(await page.getByText("4 comments",{exact:true}).count(),2);
  assert.equal(await page.getByText("5",{exact:true}).count(),2);
  assert.deepEqual(details,[]);
  assert.equal(requests,4);
  console.log("PASS privacy, empty, failure/retry, older posts, deduplication and detail links");
  for(const width of [320,360,375,390,414,430,768,1024,1440]) for(theme of ["light","dark"]){
    await page.setViewportSize({width,height:850});
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    await page.waitForTimeout(400);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator("[data-post-header]").first().getByLabel("Verified account").waitFor();
    const photo=portrait.locator("img");
    await photo.waitFor();
    assert(await photo.evaluate(img=>{
      const frame=img.parentElement.getBoundingClientRect(), rect=img.getBoundingClientRect();
      return img.naturalWidth>0 && getComputedStyle(img).objectFit==="cover" &&
        Math.abs(rect.width-frame.width)<1 && Math.abs(rect.height-frame.height)<1;
    }));
    assert.equal(await portrait.locator("svg").count(),0);
    console.log("PASS layout and full-frame photo",width,theme);
  }
  await page.getByLabel("Save post",{exact:true}).first().click();
  await page.getByLabel("Remove saved post",{exact:true}).waitFor();
  for(const name of ["Love","Me Too"]){
    const toggle=page.getByRole("button",{name:"Choose a reaction"}).first();
    if(await toggle.getAttribute("aria-expanded")==="false") await toggle.press("Enter");
    await page.getByRole("button",{name,exact:true}).first().click();
    await delay(400);
  }
  assert.equal(details.filter(path=>path==="posts/recent/react").length,2);
  hold=true;
  await visit("forest");
  await visible("Loading posts...");
  for(let i=0;i<50&&!release;i++) await delay(40);
  assert(release);
  await page.getByPlaceholder("Search Ornder").first().fill("empty");
  const emptyLink=page.locator('aside a[href="/user/empty"]').first();
  await emptyLink.waitFor();
  assert.equal(await page.locator('aside a[href="/user/private"]').count(),0);
  await emptyLink.click();
  await page.waitForURL(origin+"/user/empty");
  release();
  await visible("No public posts available.");
  assert.equal(await page.getByText("Forest recent").count(),0);
  hold=false;
  await visit("forest");
  await visible("Forest recent");
  await page.getByPlaceholder("Search Ornder").first().fill("empty");
  await emptyLink.click();
  await page.waitForURL(origin+"/user/empty");
  await visible("No public posts available.");
  restricted=true;
  const before=requests;
  await page.evaluate(()=>{
    window.stale=false;
    new MutationObserver(()=>{
      if(location.pathname==="/user/forest" && document.body.innerText.includes("Forest recent")) window.stale=true;
    }).observe(document,{subtree:true,childList:true,attributes:true});
  });
  await page.goBack();
  await visible("Profile not available");
  assert.equal(requests,before);
  assert.equal(await page.evaluate(()=>window.stale || window.profileFlashed),false);
  restricted=false;
  await page.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"ornder:profile-privacy"})));
  await visible("Forest recent");
  restricted=true;
  await page.evaluate(()=>{dispatchEvent(new Event("blur"));dispatchEvent(new Event("focus"));});
  await visible("Profile not available");
  restricted=false;
  await page.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"ornder:profile-privacy"})));
  await visible("Forest recent");
  restricted=true;
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true})));
  assert.equal(await page.getByText("Forest recent").count(),0);
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true})));
  await visible("Profile not available");
  assert.equal(privateAvatarRequests,0);
  console.log("PASS search filtering, back navigation, privacy invalidation, restored tabs");
  assert.deepEqual(errors,[]);
  console.log("PASS save, reactions and profile switch with pending list");
} catch(error) {
  console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-440),details);
  throw error;
} finally {
  await browser.close();
  server.kill();
}
