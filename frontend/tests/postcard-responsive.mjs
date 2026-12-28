// Run against a production build. Pass --before on the original build or
// --after on the updated build to save local screenshots under coverage/.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const before = process.argv.includes("--before");
const capture = before || process.argv.includes("--after");
const output = "coverage/postcard/" + (before ? "before" : "after");
if (capture) await mkdir(output, { recursive: true });
const origin = "http://127.0.0.1:3518";
const browser = await chromium.launch({channel:"chrome"});
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3518"], {
  env:{...process.env,JWT_ACCESS_COOKIE:"postcard_test"}, windowsHide:true, stdio:"ignore"
});
const page = await browser.newPage({viewport:{width:1440,height:950}, reducedMotion:"reduce"});
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.context().addCookies([{name:"postcard_test",value:"fixture",url:origin}]);
await page.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
const author = {type:"public",display:"Amara Okafor",username:"amara",clickable:true,is_verified_admin:true};
const post = {
  id:"garden", author_info:author, created_at:new Date(Date.now()-7200000).toISOString(),
  category:"mental_health", intent:"advice", is_anonymous:false, is_mine:false, is_saved:false,
  content:"I started taking a short walk before work. The quiet has made my mornings feel a little lighter. What helps you start the day?",
  allow_comments:true, comments_count:12, reactions:{love:16,me_too:7,mine:[]}
};
const long = "an_unusually_long_username_123";
const posts = [post, {...post,id:"hidden",is_anonymous:true,author_info:{type:"anonymous",display:"Anonymous",clickable:false,username:null},
  content:"Today I finally asked for help. It was hard to say out loud, but I am glad I did."},
  {...post,id:"long",author_info:{...author,display:long,username:long},content:(post.content+" ").repeat(12)}];
const list = results => ({count:results.length,results,next:null,previous:null});
await page.route("**/*", route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.replace("/api/proxy/","").replace(/\/$/,"");
  const reply=json=>route.fulfill({json,headers:{"x-ornder-access-for":"1800"}});
  if(path==="accounts/me") return reply({id:"me",username:"reader",display_name:"Reader",is_email_verified:true});
  if(path==="accounts/me/stand-with") return reply(list(["amara",long].map(username=>({target:{id:username,username,is_private:false}}))));
  if(path.startsWith("accounts/profile/")) return reply({id:"author",username:path.split("/")[2],is_private:false,standing_with:true});
  if(path==="posts") return reply(list(posts));
  if(path==="communities/hub") return reply({random_posts:[],suggested_communities:[],trending_articles:[]});
  return reply(list([]));
});
try {
  for(let i=0;i<80;i++){
    if(server.exitCode!==null) throw Error("Next server failed");
    if(await fetch(origin+"/home").catch(()=>null)) break;
    await delay(200);
  }
  await page.goto(origin+"/home",{waitUntil:"domcontentloaded"});
  const cards=page.locator("article").filter({has:page.locator("[data-post-header]")});
  await cards.nth(2).locator("[data-unity-badge]").waitFor();
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const first=cards.first();
  const trigger=first.getByRole("button",{name:"More post actions"});
  const info=page.getByRole("menuitem",{name:"Post information"});
  const dialog=page.getByRole("dialog",{name:"About this post"});
  const bounds=async locator=>{
    await delay(180);
    const box=await locator.boundingBox();
    if(before && box.x+box.width>page.viewportSize().width) return console.log("before overflow",box);
    assert(box && box.x>=0 && box.y>=0 && box.x+box.width<=page.viewportSize().width && box.y+box.height<=950,JSON.stringify(box));
  };
  for(const width of [1440,1024,768,430,414,390,375,360,320]){
    await page.setViewportSize({width,height:950});
    await delay(350);
    for(const theme of ["light","dark"]){
      await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
      await page.mouse.move(0,0);
      await delay(210);
      const prefix=output+"/"+width+"-"+theme;
      const rows=await cards.evaluateAll(nodes=>nodes.map(card=>{
        const header=card.querySelector("[data-post-header]");
        const rect=node=>node.getBoundingClientRect();
        const headerNodes=header.querySelectorAll("[data-post-avatar],.truncate,[data-unity-badge] svg,time,button");
        const centers=nodes=>Array.from(nodes,node=>rect(node).y+rect(node).height/2);
        const spread=values=>Math.max(...values)-Math.min(...values);
        const actions=card.querySelectorAll('button[aria-label="Choose a reaction"],button[aria-label="Open comments"],button[aria-label="Send a private letter"],button[aria-label="Save post"]');
        return {overflow:Math.max(card.scrollWidth-card.clientWidth,header.scrollWidth-header.clientWidth,document.documentElement.scrollWidth-innerWidth),
          header:spread(centers(headerNodes)),actions:spread(centers(actions)),buttons:actions.length,
          metadata:/Mental Wellbeing|Looking for advice/.test(card.innerText),
          verified:!!header.querySelector('[aria-label="Verified account"]'),unity:!!header.querySelector("[data-unity-badge]"),
          avatar:rect(header.querySelector("[data-post-avatar]")).width};
      }));
      assert.equal(rows.length,3);
      console.log(width,theme,"metadata",rows[0].metadata,"action row spread",rows[0].actions,"overflow",rows[0].overflow);
      if(capture){
        for(const [index,name] of ["public","anonymous","long"].entries()){
          await cards.nth(index).screenshot({path:prefix+"-"+name+".png",animations:"disabled"});
        }
      }
      for(const [index,row] of rows.entries()){
        assert(row.header<=2 && row.overflow<=1 && row.buttons===4,JSON.stringify(row));
        assert.equal(row.verified,index!==1);
        assert.equal(row.unity,index!==1);
        assert.equal(row.avatar,width<640?40:48);
        if(!before) assert(row.actions<=2 && !row.metadata,JSON.stringify(row));
      }
      await first.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
      await trigger.press("Enter");
      await info.waitFor();
      await bounds(page.getByRole("menu"));
      await info.press("Enter");
      await dialog.waitFor();
      await bounds(dialog);
      assert.deepEqual(await dialog.locator("dt").allTextContents(),["Topic","Intent","Posted"]);
      assert.deepEqual(await dialog.locator("dd").allInnerTexts(),["Mental Wellbeing","Looking for advice","2h"]);
      if(capture) await dialog.screenshot({path:prefix+"-info.png",animations:"disabled"});
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      if(!before) assert(await trigger.evaluate(el=>el===document.activeElement));
    }
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.kill();
}
