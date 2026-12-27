// Run after a production build. No request is sent to an external origin.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const now = new Date(Date.now()-120000).toISOString();
const row = (id,type,masked_title,link="") => ({
  id,type,masked_title,link,body:"Fixture "+id,created_at:now,is_read:false,target_is_anonymous:false,
  actor_info:{type:"system",display:"Ornder"}
});
const social = (id,type,title) => ({
  ...row(id,type,title,"/posts/example/"),body:type==="comment"?"@forest":"",actor_info:{type:"public",username:"forest",display:"Forest",clickable:true},
});
let rows = [
  {...row(5,"letter","You Someone a Someone Someone","/letters/l/"),target_is_anonymous:true},
  social(4,"comment","New reply to your comment"),social(3,"comment","New comment on your post"),
  social(2,"reaction",'Someone sent "me too" on your post'),social(1,"reaction","Someone sent love on your post"),
];
if (process.argv.includes("--django")) {
  const log = execFileSync("python",["-B","tests/notification-audit.py","--json"],{encoding:"utf8"});
  rows = JSON.parse(log.split("\n").find(line=>line.startsWith("FIXTURE ")).slice(8));
  console.log(log.replace(/^FIXTURE .*$/m,""));
}
const origin = "http://127.0.0.1:3498";
const browser = await chromium.launch({channel:"chrome"});
const server = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3498"],{
  env:{...process.env,DJANGO_API_URL:"https://fixture.invalid"},windowsHide:true,stdio:"ignore"
});
const context = await browser.newContext({viewport:{width:1280,height:850}});
context.setDefaultTimeout(10000);
const errors=[];
let listStatus=200;
let denyCount=false, fail=false, counts=0, lists=0, limited=false;
const prefs={email_comments:false,email_letters:false,email_digest:false,push_comments:false,push_letters:false};
await context.addInitScript(()=>{
  sessionStorage.setItem("ornder-initial-splash-completed","true");
});
await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.slice("/api/proxy/".length);
  const reply=(json,status=200)=>route.fulfill({json,status,headers:{"x-ornder-access-for":"1800","retry-after":"30"}});
  if(path==="communities/hub")return reply({random_posts:[],trending_articles:[],suggested_communities:[]});
  if(path==="accounts/me/stand-with")return reply({results:[{target:{username:"forest"}}],next:null});
  if(path==="accounts/me")return reply({id:"a",username:"river",display_name:"River",is_email_verified:true});
  if(path==="notifications/preferences"){
    if(req.method()==="PATCH")Object.assign(prefs,req.postDataJSON());
    return reply(prefs);
  }
  if(path==="notifications/unread-count"){
    counts++;
    if(denyCount)return reply({},403);
    if(limited)return reply({},429);
    return reply({count:rows.filter(r=>!r.is_read).length});
  }
  if(path==="notifications"){
    lists++;
    if(listStatus===0)return route.abort("internetdisconnected");
    if(listStatus!==200)return reply({},listStatus);
    const page=Number(url.searchParams.get("page"));
    return reply({results:page===1?rows.slice(0,3):rows.slice(2),next:page===1 && rows.length>3?"page2":null,count:rows.length});
  }
  if(path.startsWith("notifications/")){
    if(fail){await delay(250);return reply({},500);}
    const id=Number(path.split("/")[1]);
    if(req.method()==="DELETE"){
      rows=rows.filter(r=>r.id!==id);
      return route.fulfill({status:204});
    }
    if(path==="notifications/read-all"){
      rows.forEach(r=>{r.is_read=true;});
      return reply({marked_read:rows.length});
    }
    rows.find(r=>r.id===id).is_read=true;
    return reply({is_read:true});
  }
  if(path==="posts/letters/inbox")return reply({results:[{id:rows.find(r=>r.type==="letter")?.link.split("/")[2],content:"Letter fixture",created_at:now,is_read:true}]});
  return reply({count:0,results:[],next:null});
});
const open = async width=>{
  const p=await context.newPage();
  p.on("pageerror",e=>errors.push(e.message));
  if(width===375)await p.clock.install();
  await p.setViewportSize({width,height:850});
  await p.goto(origin+"/notifications");
  return p;
};
const summary=(p,count)=>p.getByText(count+" unread notification"+(count===1?"":"s"),{exact:true}).waitFor();
const cards=p=>p.locator('[aria-label^="Open notification:"]');
const remove=p=>p.locator('[aria-label="Delete notification"]').first();
const focus=p=>p.evaluate(()=>window.dispatchEvent(new Event("focus")));
try {
  for(let i=0;i<60;i++){
    if(await fetch(origin+"/notifications").catch(()=>null))break;
    await delay(200);
  }
  const page=await open(1280);
  await summary(page,5).catch(async error=>{ console.log(page.url(),errors,(await page.locator("body").innerText()).slice(0,400)); throw error; });
  await cards(page).nth(2).waitFor();
  assert.equal(counts,1);
  assert.equal(lists,1);
  assert.equal(await page.locator('[aria-label="Notifications, 5 unread"]').count(),2);
  assert.doesNotMatch(await page.locator("body").innerText(),/forest|Someone a Someone/i);
  await page.setViewportSize({width:390,height:850});
  const preview=page.getByRole("region",{name:"Recent notifications"});
  const refreshed=page.waitForResponse(r=>r.url().includes("/api/proxy/notifications?"));
  await page.getByRole("button",{name:"Notifications, 5 unread"}).click();
  await cards(preview).nth(1).waitFor();
  assert.equal(await preview.getByText("You received a new letter").count(),0);
  assert.equal(await page.locator('aside nav a[href="/letters"]').count(),1);
  assert.equal(await page.locator('aside nav a[href="/settings"]').count(),0);
  await refreshed;
  assert.equal(counts,1);
  assert.equal(lists,2);
  assert(rows.every(row=>!row.is_read));
  await page.keyboard.press("Escape");
  await preview.waitFor({state:"hidden"});
  await page.setViewportSize({width:1280,height:850});
  console.log("PASS preview refresh shares badge and does not mark items read");
  await cards(page).first().click();
  await page.getByText("Letter fixture").waitFor();
  await page.getByRole("button",{name:"Close letter"}).last().click();
  await summary(page,4);
  await page.getByText("Load more",{exact:true}).click();
  await cards(page).nth(4).waitFor();
  assert.equal(await cards(page).count(),5);
  if (!process.argv.includes("--django")) {
    await cards(page).locator("[data-unity-badge]").nth(1).waitFor();
    assert.equal(await cards(page).locator("[data-unity-badge]").count(),2);
    assert.equal(await cards(page).nth(1).locator("[data-unity-badge]").count(),0);
  }
  assert.match(await page.locator("body").innerText(),/sent love/);
  assert.match(await page.locator("body").innerText(),/me too/);
  console.log("PASS shared count, private actors, letter dialog, read and overlapping pagination");
  const mobile=await open(375);
  await summary(mobile,4);
  await mobile.evaluate(()=>document.documentElement.classList.add("dark"));
  await mobile.getByRole("button",{name:"Notifications, 4 unread"}).click();
  const dropdown=mobile.getByRole("region",{name:"Recent notifications"});
  await cards(dropdown).first().waitFor();
  assert.equal(await dropdown.getByText("You received a new letter").count(),0);
  assert.equal(await dropdown.evaluate(node=>node.scrollWidth<=node.clientWidth),true);
  await mobile.keyboard.press("Escape");
  await dropdown.waitFor({state:"hidden"});
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  fail=true;
  await remove(page).click();
  await cards(page).filter({hasText:"You received a new letter"}).waitFor();
  await page.getByText("Mark all as read").click();
  await summary(page,0);
  await summary(page,4);
  fail=false;
  await remove(page).click();
  await cards(mobile).filter({hasText:"You received a new letter"}).waitFor({state:"hidden"});
  await remove(page).click();
  await summary(mobile,3);
  await mobile.getByText("Mark all as read").click();
  await summary(page,0);
  console.log("PASS mobile, failed delete and mark-all rollback, cross-tab deletion and read-all");
  rows.unshift(row(20,"system","New login to your account","/settings/security/"));
  await delay(300);
  await mobile.clock.fastForward(60000);
  await mobile.getByText("New login to your account").waitFor();
  await summary(mobile,1);
  await page.evaluate(()=>window.dispatchEvent(new Event("ornder:session-change")));
  await cards(page).first().waitFor({state:"hidden"});
  await focus(page);
  await page.close();
  await mobile.evaluate(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await delay(300);
  const paused=counts;
  await mobile.clock.fastForward(61000);
  await delay(250);
  assert.equal(counts,paused);
  rows.unshift(row(21,"moderation","Content reviewed"),row(22,"discussion","New discussion message"));
  await mobile.evaluate(()=>{delete document.hidden; window.dispatchEvent(new Event("focus"));});
  await summary(mobile,3);
  await mobile.getByText("Content reviewed").waitFor();
  assert.equal(await mobile.locator('[aria-label="Notifications, 3 unread"]:visible').count(),1);
  await delay(300);
  denyCount=true;
  const previousCount=counts;
  await mobile.clock.fastForward(57000);
  await delay(100);
  assert.equal(counts,previousCount);
  await mobile.clock.fastForward(3000);
  const retry=mobile.getByRole("button",{name:"Retry",exact:true});
  await retry.waitFor();
  const denied=counts;
  await mobile.clock.fastForward(61000);
  await delay(250);
  assert.equal(counts,denied);
  denyCount=false;
  await retry.click();
  await retry.waitFor({state:"hidden"});
  assert.equal(counts,denied+1);
  console.log("PASS badge denial pauses automatic retry and allows manual recovery");
  limited=true;
  const throttled=mobile.waitForResponse(r=>r.status()===429);
  await delay(250);
  await mobile.clock.fastForward(60000);
  await throttled;
  await delay(350);
  const before=counts;
  await focus(mobile);
  await mobile.clock.fastForward(27000);
  await delay(100);
  assert.equal(counts,before);
  limited=false;
  const recovered=mobile.waitForResponse(r=>r.url().endsWith("notifications/unread-count") && r.status()===200);
  await mobile.clock.fastForward(3100);
  await recovered;
  assert.equal(counts,before+1);
  // Discard the simulated future deadline before returning to wall time.
  await mobile.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith("ornder:retry:")).forEach(key=>localStorage.removeItem(key)));
  console.log("PASS visible polling, hidden pause, focus and Retry-After");
  await mobile.goto(origin+"/settings/notifications");
  const comments=mobile.getByRole("switch",{name:"Comments"});
  assert(await comments.last().isDisabled());
  await comments.first().click();
  await mobile.getByText("Your notification preferences have been saved.").waitFor();
  assert.equal(prefs.email_comments,true);
  await mobile.goto(origin+"/notifications");
  await summary(mobile,3);
  const destination=rows.find(r=>r.type==="comment").link.replace("/posts/","/post/").replace(/\/$/,"");
  await mobile.getByText("Load more",{exact:true}).click();
  await cards(mobile).filter({hasText:"New comment on your post"}).click();
  await mobile.waitForURL(origin+destination);
  await mobile.close();
  listStatus=401;
  const failed=await open(375);
  const retryList=failed.getByRole("button",{name:"Retry",exact:true});
  for(const [status,message] of [[401,"Sign in to load notifications."],[403,"Access denied while loading notifications."],[0,"Network unavailable."],[503,"Could not load notifications."]]){
    listStatus=status;
    if(status!==401)await retryList.click();
    await failed.getByText(message,{exact:false}).first().waitFor();
    assert.equal(await failed.getByText("Nothing to see here yet").count(),0);
  }
  listStatus=200;
  rows=[];
  await retryList.click();
  await failed.getByText("Nothing to see here yet").waitFor();
  await summary(failed,0);
  console.log("PASS failed list requests remain distinct from successful empty pages");
  assert.deepEqual(errors,[]);
  console.log("PASS native preferences, unavailable push and post destination");
} finally {
  await context.unrouteAll({behavior:"wait"});
  await browser.close();
  server.kill();
}
