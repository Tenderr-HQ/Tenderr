// Run after npm run build. Successful details here are fixtures. The Django
// reproduction lives in profile_contract.py and tests the actual views.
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
await page.route("**/*", async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.replace("/api/proxy/","").replace(/\/$/,"");
  const reply=(json,status=200)=>route.fulfill({json,status,headers:{"x-ornder-access-for":"1800"}});
  if(path==="accounts/me") return reply({id:"a",username:"river",display_name:"River",is_email_verified:true});
  if(path==="settings/appearance") return reply({theme,font_size:"medium"});
  if(path.startsWith("accounts/profile/")){
    const username=path.split("/")[2];
    if(username==="denied") return reply({detail:"Denied"},403);
    return reply({id:username,username,display_name:username,is_private:username==="private",
      has_blocked_me:username==="blocked",blocked_by_me:username==="blocking",standing_with:false});
  }
  if(path==="posts/explore/search") return reply({
    users:list([{id:"empty",username:"empty",display_name:"Empty"}]),posts:list([]),communities:list([])
  });
  if(path==="posts"){
    requests++;
    assert.equal(url.searchParams.get("tab"),"for_you");
    if(url.searchParams.get("page")==="2") return reply(list([post,older,older]));
    if(page.url().endsWith("/empty")) return reply(list([]));
    return reply(list([...excluded,{...post,id:"removed"},post],"http://testserver/api/posts/?page=2"));
  }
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
  for(const name of ["blocked","blocking","private","denied"]){
    await visit(name);
    await visible(name==="private"?"This account is private":name==="denied"?"This profile is private or unavailable.":"This profile is unavailable.");
  }
  assert.equal(requests,0);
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
  assert.deepEqual(details,["posts/removed","posts/recent","posts/removed","posts/recent","posts/older"]);
  console.log("PASS privacy, empty, failure/retry, older posts, deduplication and detail links");
  for(const width of [375,1440]) for(theme of ["light","dark"]){
    await page.setViewportSize({width,height:850});
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    await page.waitForTimeout(400);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator("[data-post-header]").first().getByLabel("Verified account").waitFor();
    console.log("PASS layout",width,theme);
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
  await page.locator('aside a[href="/user/empty"]').first().click();
  await page.waitForURL(origin+"/user/empty");
  release();
  await visible("No public posts available.");
  assert.equal(await page.getByText("Forest recent").count(),0);
  assert.deepEqual(errors,[]);
  console.log("PASS save, reactions and profile switch with pending detail");
} catch(error) {
  console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-440),details);
  throw error;
} finally {
  await browser.close();
  server.kill();
}
