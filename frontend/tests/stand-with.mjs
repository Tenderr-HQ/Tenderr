// Run against a local production build. No API request leaves the browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3488";
const browser = await chromium.launch({ channel: "chrome" });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3488"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "stand_test" }, windowsHide: true,
});
const context = await browser.newContext({ viewport: { width: 320, height: 850 } });
const page = await context.newPage();
page.setDefaultTimeout(7000);
await page.context().addCookies([{name:"stand_test",value:"fixture",url:origin}]);
await context.addInitScript(() => sessionStorage.setItem("ornder-initial-splash-completed","true"));
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const viewer = {id:"me",username:"viewer",display_name:"Viewer",is_email_verified:true};
const author = {type:"public",display:"Long Name ".repeat(22),username:"river",clickable:true,is_verified_admin:true};
const post = {id:"first",author_info:author,created_at:new Date(Date.now()-172800000).toISOString(),
  category:"career",intent:"talk",content:"Sample body",allow_comments:true,is_anonymous:false,is_mine:false,
  reactions:{love:0,me_too:0,mine:[]},comments_count:0,is_saved:false};
const posts = [post,{...post,id:"second",author_info:{...author,avatar_url:"/OrnderLogo.png"}},{...post,id:"other",author_info:{...author,username:"sky",display:"Sky"}},
  {...post,id:"masked",is_anonymous:true},{...post,id:"own",is_mine:true,author_info:{...author,username:"viewer"}},
  {...post,id:"private",author_info:{...author,type:"private",username:null,clickable:false}},
  {...post,id:"blocked",author_info:{...author,username:"blocked"}}];
const list = (results,next=null) => ({results,count:results.length,next,previous:null});
const community = {slug:"garden",id:"c",name:"Garden",is_member:false,member_count:8};
const article = {...post,community:"c",kind:"article",title:"Test article",status:"approved",can_delete:false};
let supported = false, fail = false, toggles = 0, release;
const writes = [];
let pages = 0, lookups = 0;
const peer = {username:"river",id:"river",display_name:"River"};
const comment = {id:"c1",author_info:author,content:"Public comment",is_anonymous:false,created_at:post.created_at,replies_count:1,can_reply:true};
await context.route("**/api/**", async route => {
  const req=route.request(), url=new URL(req.url()), path=url.pathname.replace("/api/proxy/","").replace(/\/?$/, "/");
  const reply = (json,status=200) => route.fulfill({json,status,headers:{"x-ornder-access-for":"1800"}});
  if (req.method() !== "GET") writes.push(path);
  if (path==="accounts/me/") return reply(viewer);
  if (path==="accounts/me/stand-with/") {
    pages++;
    if (url.searchParams.get("page")==="1") return reply(list([], "page2"));
    return reply(list(supported ? [{target:{username:"river"}}] : []));
  }
  if (path==="accounts/profile/river/posts/") return reply(list([post,posts[1]]));
  if (path.startsWith("accounts/profile/")) {
    lookups++;
    const username=path.split("/")[2];
    return reply({username,id:username,is_private:false,standing_with:username==="river" && supported,blocked_by_me:username==="blocked",display_name:"River"});
  }
  if (path==="accounts/river/stand-with/") {
    toggles++;
    await new Promise(resolve => { release = resolve; });
    if (fail) return reply({detail:"Unavailable."},403);
    supported = !supported;
    return reply({standing_with:supported});
  }
  if (path==="posts/explore/search/") return reply({users:list([{username:"river",id:"river",display_name:"River"}]),posts:list([post]),communities:list([])});
  if (path==="posts/mine/") return reply(list([
    {...posts[4],status:"approved",is_removed:false},
    {...posts[4],id:"unknown",content:"History record"},
    {...posts[4],id:"deleted",content:"Deleted canary",is_removed:true}
  ]));
  if (path==="posts/" || path==="posts/saved/") return reply(list(posts));
  if (path==="accounts/me/companions/") return reply(list([{id:1,peer,status:"accepted",created_at:post.created_at}]));
  if (path==="posts/first/comments/") return reply(list([comment,{...comment,id:"c2",is_anonymous:true,replies_count:0}]));
  if (path==="posts/comments/c1/replies/") return reply(list([{...comment,id:"r1",parent:"c1",replies_count:0}]));
  if (path==="posts/first/") return reply(post);
  if (path==="posts/first/save/") return reply({saved:true});
  if (path==="posts/first/react/") return reply({toggled:true,type:"love"});
  if (path==="communities/hub/") return reply({random_posts:[article],suggested_communities:[community],trending_articles:[article]});
  if (path==="communities/garden/") return reply({...community,viewer_role:null,admins:[]});
  if (path==="communities/posts/first/") return reply(article);
  if (path==="communities/garden/posts/") return reply(list([article]));
  return reply(list([]));
});

const headers=page.locator("[data-post-header]:visible");
const badge='[data-unity-badge] svg';
const more=i=>headers.nth(i).getByRole("button",{name:"More post actions"});
const action=name=>page.getByRole("menuitem",{name,exact:true});
const open=async i=>{ await more(i).click(); await page.getByRole("menu").waitFor(); };
const go=async path=>{
  await page.goto(origin+path,{waitUntil:"domcontentloaded"});
  await headers.first().locator("time").waitFor();
};
async function checkHeader(header, expectBadge, long=true) {
  await header.evaluate(el=>Promise.all((el.closest(".route-enter")?.getAnimations() ?? [])
    .map(animation=>animation.finished.then(()=>true))));
  const info=await header.evaluate((el,selector)=>{
    const time=el.querySelector("time"), supported=el.querySelector(selector), menu=el.querySelector("button");
    const name=el.querySelector(".truncate");
    const avatar=el.querySelector("[data-post-avatar]");
    const rect=node=>node.getBoundingClientRect();
    const box=rect(el);
    const nodes=[avatar,name,time,menu];
    const style=getComputedStyle(avatar);
    const centers=nodes.map(n=>rect(n).top+rect(n).height/2);
    return {
      line: Math.max(...centers)-Math.min(...centers),
      supported:!!supported, end:box.right-rect(menu).right,
      outline:style.outline, offset:style.outlineOffset,
      rounded:parseFloat(style.borderRadius)>=50 || style.borderRadius.includes("infinity"),
      oldIndicator:!!el.querySelector('svg.lucide-heart'),
      gap:rect(name).left-rect(avatar).right,
      fits:box.left>=0 && box.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1,
      nowrap:getComputedStyle(el).flexWrap, time:getComputedStyle(time).whiteSpace,
      avatarSize:[rect(avatar).width,rect(avatar).height],
      avatar:avatar && rect(avatar).width===rect(avatar).height && rect(avatar).width>=36,
      truncated: name && name.scrollWidth>name.clientWidth && getComputedStyle(name).textOverflow==="ellipsis",
      overflow:document.documentElement.scrollWidth-innerWidth,
    };
  },badge);
  assert.equal(info.supported,expectBadge);
  assert(!info.oldIndicator);
  assert(info.line<=2 && info.fits && info.end<2 && info.avatar && info.overflow<=1, JSON.stringify(info));
  assert(info.nowrap==="nowrap" && info.time==="nowrap" && info.gap>=4);
  assert(info.outline.includes("none"));
  if (expectBadge) {
    const box = await header.locator(badge).boundingBox();
    assert.equal(box.width,16);
    assert.equal(box.height,16);
    assert.equal(await header.getByLabel("Verified account").count(),1);
  }
  if (long) assert(info.truncated,JSON.stringify(info));
}

async function select(name) {
  await open(0);
  // The menu waits for the profile permission lookup before exposing this action.
  await action(name).waitFor();
  assert.equal(await action(name).locator("svg").count(),1);
  await action(name).click();
  await page.getByRole("menu").waitFor({state:"hidden"});
  for(let n=0;n<100&&!release;n++) await delay(20);
  assert(release);
}

async function finish() {
  const response=page.waitForResponse(res=>res.url().endsWith("accounts/river/stand-with"));
  release();
  release=undefined;
  await (await response).finished();
}

try {
  for(let i=0;i<60;i++){
    if(server.exitCode!==null) throw Error("Local test server stopped");
    if(await fetch(origin+"/home").catch(()=>null))break;
    await delay(200);
  }
  await go("/home");
  await checkHeader(headers.first(),false);
  const geometry=()=>headers.first().evaluate(el=>Array.from(el.querySelectorAll("[data-post-avatar],button"),node=>{
    const {x,width,height}=node.getBoundingClientRect();
    return {x,width,height};
  }));
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const before=await geometry();
  await select("Stand with");
  assert.deepEqual(await geometry(),before);
  assert.equal(await headers.locator(badge).count(),2);
  await open(1);
  await action("Undo Stand with").waitFor();
  assert(await action("Undo Stand with").isDisabled());
  await page.keyboard.press("Escape");
  await finish();
  assert.equal(toggles,1);
  assert.equal(pages,2);
  for (const width of [320,360,375,390,414,768,1440]) {
    await page.setViewportSize({width,height:900});
    for (const theme of ["light","dark"]) {
      await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
      await checkHeader(headers.first(),true);
      await checkHeader(headers.nth(1),true);
      assert.equal(await headers.nth(1).locator("[data-post-avatar] img").count(),1);
      await checkHeader(headers.nth(3),false,false);
    }
    await open(0);
    const menu=await page.getByRole("menu").boundingBox();
    assert(menu.x>=0 && menu.x+menu.width<=width && menu.y>=0);
    await page.keyboard.press("Escape");
    console.log("PASS single line, truncation, badge, avatar and menu",width);
  }
  for (const i of [3,4,5,6]) {
    await open(i);
    if(i===6) await action("Unblock user").waitFor();
    assert.equal(await page.getByRole("menuitem",{name:/Stand with/i}).count(),0);
    await page.keyboard.press("Escape");
  }
  await page.reload();
  await headers.first().locator(badge).waitFor();
  assert.equal(await headers.locator(badge).count(),2);
  await page.getByPlaceholder("Search Ornder").first().fill("river");
  await page.locator('aside a[href="/user/river"] [data-unity-badge]').first().waitFor();
  const search = page.locator("aside [data-post-header]").last();
  await search.locator(badge).waitFor();
  await checkHeader(search,true);
  await page.locator('aside a[href="/post/first"]').click();
  await page.waitForURL(origin+"/post/first");
  await page.getByText("Join the conversation.",{exact:true}).waitFor();
  await headers.first().locator(badge).waitFor();
  await checkHeader(headers.first(),true);
  await page.locator('article [data-unity-badge] svg[width="14"]').first().waitFor();
  assert.equal(await page.locator('article [data-unity-badge] svg[width="14"]').count(),1);
  fail=true;
  await select("Undo Stand with");
  assert.equal(await headers.locator(badge).count(),0);
  await finish();
  await headers.first().locator(badge).waitFor();
  await page.getByText("This action isn't available.").waitFor();
  fail=false;
  await select("Undo Stand with");
  await finish();
  assert.equal(await headers.locator(badge).count(),0);
  fail=true;
  await select("Stand with");
  await headers.first().locator(badge).waitFor();
  await finish();
  await headers.first().locator(badge).waitFor({state:"hidden"});
  fail=false;
  console.log("PASS optimistic toggle, duplicate prevention, privacy, refresh and rollback in both directions");
  await go("/user/river");
  const start = page.getByRole("button",{name:"Stand With",exact:true});
  const stop = page.getByRole("button",{name:"You stand with this person",exact:true});
  await start.click();
  await stop.waitFor();
  for(let n=0;n<100&&!release;n++) await delay(20);
  await finish();
  for (const width of [320,360,375,390,414,768,1440]) {
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(w=>innerWidth===w,width);
    // The dashboard animates sidebar padding across the desktop breakpoint.
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(animation=>
      animation.transitionProperty==="padding-left").map(animation=>animation.finished)));
    const box=await stop.boundingBox(), svg=await stop.locator("svg").boundingBox();
    assert(box.width>=44 && box.height>=44 && svg.width===24 && svg.height===24);
    assert.equal(await page.locator('section[aria-labelledby="profile-name"] [data-unity-badge]').count(),1);
    await stop.focus();
    await page.keyboard.press("Enter");
    const menu=await action("Stop standing with").boundingBox();
    assert(menu.x>=0 && menu.x+menu.width<=width,JSON.stringify({width,box,menu}));
    await page.keyboard.press("Escape");
    assert(await stop.evaluate(el=>document.activeElement===el));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.keyboard.press("Space");
  await action("Stop standing with").click();
  await start.waitFor();
  for(let n=0;n<100&&!release;n++) await delay(20);
  await finish();
  console.log("PASS profile sizes, keyboard menu, dismissal and removal");
  await go("/profile");
  const ownCard = page.locator("article").filter({hasText:"Sample body"});
  await ownCard.getByRole("button",{name:"Choose a reaction"}).first().waitFor();
  await ownCard.getByRole("button",{name:"Open comments"}).waitFor();
  await ownCard.getByRole("button",{name:"Save post"}).waitFor();
  const history=page.locator("article").filter({hasText:"History record"});
  await history.waitFor();
  assert.equal(await history.getByRole("button",{name:"Choose a reaction"}).count(),0);
  assert.equal(await page.getByText("Deleted canary").count(),0);
  await page.getByText("Deleted post",{exact:true}).waitFor();
  assert.equal(await ownCard.getByRole("button",{name:"Send a private letter"}).count(),0);
  await open(0);
  assert.equal(await page.getByRole("menuitem",{name:/Stand with/i}).count(),0);
  await page.keyboard.press("Escape");
  await go("/saved");
  await select("Stand with");
  await finish();
  await go("/communities");
  await headers.first().locator(badge).waitFor();
  assert.equal(await headers.locator(badge).count(),2);
  await open(0);
  await action("Undo Stand with").waitFor();
  await action("Post information").click();
  await page.getByText("About this post").waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({width:320,height:850});
  await go("/communities/posts/first?community=garden&kind=article");
  await headers.first().locator(badge).waitFor();
  await checkHeader(headers.first(),true);
  await go("/home");
  await headers.first().locator(badge).waitFor();
  await open(0);
  for (const name of ["Report post","Copy post link","Share post","Post information","Undo Stand with"]) {
    await action(name).waitFor();
  }
  await page.keyboard.press("Escape");
  const first=page.locator("article").filter({has:headers.first()}).first();
  await first.getByLabel("Save post",{exact:true}).click();
  await first.getByLabel("Remove saved post").waitFor();
  await page.locator("[data-sonner-toast]").first().waitFor({state:"hidden",timeout:10000});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  const reaction = first.getByRole("button",{name:"Choose a reaction"});
  await reaction.evaluate(button => button.scrollIntoView({block:"center",behavior:"instant"}));
  await reaction.hover();
  // Keyboard activation avoids crossing the hover gap underneath the sticky mobile header.
  const love=first.getByRole("button",{name:"Love",exact:true});
  await love.waitFor();
  await love.press("Enter");
  await first.getByRole("button",{name:"Open comments"}).click();
  const comments=page.getByLabel("Post comments");
  await comments.waitFor();
  await comments.getByText("View 1 reply").click();
  await comments.locator('[data-unity-badge] svg[width="14"]').nth(1).waitFor();
  assert.equal(await comments.locator("[data-unity-badge]").count(),2);
  await page.getByRole("button",{name:"Close comments"}).last().click();
  await first.getByRole("button",{name:"Send a private letter"}).click();
  await page.getByLabel("Close letter dialog").waitFor();
  assert(writes.includes("posts/first/react/") && writes.includes("posts/first/save/"));
  const other=await context.newPage();
  other.setDefaultTimeout(8000);
  await other.goto(origin+"/profile/companions");
  const companion = other.locator('a[href="/user/river"] [data-unity-badge]');
  await companion.waitFor();
  await go("/home");
  await headers.first().locator(badge).waitFor();
  await select("Undo Stand with");
  await finish();
  await companion.waitFor({state:"hidden"});
  await select("Stand with");
  await finish();
  await companion.waitFor();
  await other.close();
  await page.evaluate(()=>window.dispatchEvent(new Event("ornder:session-change")));
  await headers.first().locator(badge).waitFor({state:"hidden"});
  viewer.id="different"; viewer.username="secondviewer"; supported=false;
  const beforePages = pages, beforeLookups = lookups;
  posts.push(...Array.from({length:100-posts.length},(_,index)=>({
    ...post,id:"load"+index,author_info:{...author,username:"person"+index}
  })));
  await go("/home");
  await headers.nth(99).waitFor({timeout:15000});
  await checkHeader(headers.first(),false);
  assert.equal(pages-beforePages,2);
  assert.equal(lookups-beforeLookups,0);
  assert.equal(await headers.locator(badge).count(),0);
  console.log("PASS 100 posts, two list pages, zero profile lookups");
  console.log("PASS comments, replies, companions, cross-tab sync, session reset and second viewer");
  assert.deepEqual(errors,[]);
  console.log("PASS saved, discovery, trending, detail, information, reactions, save and letter dialog");
} catch(error) {
  console.error(page.url(), errors, (await page.locator("body").innerText()).slice(0,480));
  throw error;
} finally {
  await browser.close();
  server.kill();
}
