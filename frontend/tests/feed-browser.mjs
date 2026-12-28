import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3529";
const server = spawn(process.execPath, ["--require","./tests/feed-upstream.cjs","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3529"], {
  env:{...process.env,DJANGO_API_URL:"https://feed.fixture.invalid",JWT_ACCESS_COOKIE:"feed_test",JWT_REFRESH_COOKIE:"feed_refresh"},
  windowsHide:true,stdio:"ignore"
});
const browser = await chromium.launch({channel:"chrome"});
try {
  for(let i=0;i<80;i++){
    if(server.exitCode!==null) throw Error("Next server failed");
    if(await fetch(origin+"/home").catch(()=>null)) break;
    await delay(200);
  }
  const page = await browser.newPage({viewport:{width:1280,height:600}});
  page.setDefaultTimeout(9000);
  await page.context().addCookies(["feed_test","feed_refresh"].map(name=>({name,value:"fixture",url:origin})));
  await page.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
  const calls = [];
  let mode = "normal";
  const list = results => ({count:results.length,results,next:null,previous:null});
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    if(!url.pathname.startsWith("/api/")) return route.continue();
    const path=url.pathname.replace("/api/proxy/","");
    const reply=json=>route.fulfill({json});
    if(path==="accounts/me") return reply({id:"me",username:"reader",display_name:"Reader",is_email_verified:true});
    if(path.endsWith("/react")) return reply({toggled:true,type:"love"});
    if(path.endsWith("/save")) return reply({saved:true});
    if(path!=="posts") return reply(list([]));
    calls.push(Object.fromEntries(url.searchParams));
    if(mode==="empty") return reply(list([]));
    if(mode==="slow") await delay(700);
    if(mode==="error" || mode==="limited") return route.fulfill({status:mode==="error"?503:429,headers:{"retry-after":"1"},json:{}});
    if(["missing","invalid","duplicate"].includes(mode)){
      const response=await route.fetch();
      const headers=response.headers();
      delete headers["x-feed-seed"];
      if(mode==="invalid") headers["x-feed-seed"]="bad";
      const json=await response.json();
      if(mode==="duplicate") {
        json.results[0].id="10";
      }
      return route.fulfill({response,headers,json});
    }
    return route.continue();
  });
  const more=page.getByText("Load more posts",{exact:true});
  const refresh=()=>tab("For you");
  const tab=name=>page.getByRole("tab",{name,exact:true}).click();
  const row=n=>page.getByText("Fixture row "+n,{exact:true}).first().waitFor();
  const manual=()=>more.evaluate(button=>{button.click();button.click();});
  const first=page.waitForResponse(r=>r.url().includes("/api/proxy/posts?tab="));
  await page.goto(origin+"/home");
  const response=await first;
  const seed=response.headers()["x-feed-seed"];
  assert.ok(seed);
  assert.equal(response.headers()["x-untrusted"],undefined);
  await row(10);
  assert.equal(await page.getByRole("button",{name:"Refresh feed"}).count(),0);
  assert.deepEqual(calls,[{tab:"for_you"}]);
  const button=name=>page.getByRole("button",{name,exact:true}).first();
  await button("Save post").click();
  await button("Remove saved post").waitFor();
  await button("Choose a reaction").evaluate(el=>el.click());
  await button("Love").click();
  await button("Open comments").click();
  await button("Send a private letter").click();
  await page.getByRole("dialog").first().waitFor();
  await page.keyboard.press("Escape");
  assert.equal(calls.length,1);
  await manual();
  await row(20);
  await more.scrollIntoViewIfNeeded();
  await row(30);
  assert.deepEqual(calls.slice(1),["2","3"].map(page=>({tab:"for_you",seed,page})));
  const order=()=>page.getByText(/^Fixture row /).allTextContents();
  const initial=await order();
  assert.deepEqual(initial,[10,20,30].flatMap(n=>Array.from({length:5},(_,i)=>"Fixture row "+(n-i))));
  console.log("PASS 3 pages, 3 browser requests, manual double click, refresh replay and scroll");
  const fresh=page.waitForResponse(r=>r.url().includes("/api/proxy/posts?tab="));
  await refresh();
  await row(10);
  assert.deepEqual(calls.at(-1),{tab:"for_you"});
  mode="limited";
  await manual();
  const retry=page.getByRole("main").getByText("Try again",{exact:true});
  await retry.waitFor();
  const limited=calls.at(-1);
  assert.notEqual(limited.seed,seed);
  await delay(1200);
  mode="error";
  await retry.click();
  await page.waitForTimeout(400);
  mode="duplicate";
  const duplicatePage=page.waitForResponse(r=>r.url().includes("/api/proxy/posts?tab="));
  await retry.click();
  const seen=new Set((await (await fresh).json()).results.map(post=>post.id));
  const overlaps=(await (await duplicatePage).json()).results.filter(post=>seen.has(post.id));
  assert.deepEqual(overlaps.map(post=>post.id),["10"]);
  console.log("CONTRACT VIOLATION simulated duplicate ID",overlaps[0].id);
  await row(19);
  assert.deepEqual(calls.slice(-3),[limited,limited,limited]);
  assert.equal((await order()).length,9);
  for(const state of ["missing","invalid"]){
    mode=state;
    await refresh();
    await page.getByText("Select For you again to reload the feed.").waitFor();
    await row(10);
    assert.equal(await more.count(),0);
  }
  mode="slow";
  await refresh();
  await delay(100);
  mode="empty";
  await tab("Latest");
  await tab("Most discussed");
  await tab("Recommended");
  await page.getByText("No posts yet").waitFor();
  await delay(850);
  assert.equal((await order()).length,0);
  assert.ok(calls.filter(r=>r.tab!=="for_you").every(r=>!r.seed));
  mode="normal";
  await tab("For you");
  await row(10);
  await page.evaluate(()=>history.pushState({}, "", "/home?test=1"));
  for(const action of ["goBack","goForward"]){
    const count=calls.length;
    await page[action]();
    await delay(500);
    await row(10);
    assert.equal(calls.length,count+1);
    assert.deepEqual(calls.at(-1),{tab:"for_you"});
  }
  await page.setViewportSize({width:390,height:650});
  await page.evaluate(()=>document.documentElement.dataset.theme="dark");
  const start=calls.length;
  await more.scrollIntoViewIfNeeded();
  await row(20);
  await more.scrollIntoViewIfNeeded();
  await row(30);
  assert.equal(calls.length,start+2);
  assert.equal(calls.at(-1).seed,calls.at(-2).seed);
  assert.deepEqual(await order(),initial);
  await page.setViewportSize({width:1280,height:600});
  await page.locator('a[href="/saved"]:visible').first().evaluate(link=>link.click());
  await page.waitForURL(origin+"/saved");
  await page.goBack();
  await row(10);
  await delay(400);
  assert.deepEqual(calls[start+2],{tab:"for_you"});
  assert.equal(calls.slice(start+2).filter(call=>!call.seed).length,1);
  console.log("PASS mobile dark scroll and route restoration");
  await page.evaluate(()=>window.dispatchEvent(new Event("ornder:session-change")));
  await page.getByRole("tab",{name:"For you",exact:true}).waitFor({state:"detached"});
  assert.equal((await order()).length,0);
  const unsafe=await page.request.get(origin+"/api/proxy/posts?tab=for_you&unsafe=1");
  assert.equal(unsafe.status(),502);
  console.log("PASS recovery, duplicates, missing/invalid seed, tabs, history, session clearing, unsafe next");
} finally {
  await browser.close();
  server.kill();
}
