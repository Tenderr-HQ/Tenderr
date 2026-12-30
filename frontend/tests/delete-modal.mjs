// Run against a production build. Pass --before on the original build or
// --after on the updated build to save local screenshots under coverage/.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const before = process.argv.includes("--before");
const capture = before || process.argv.includes("--after");
const output = "coverage/delete/" + (before ? "before" : "after");
if (capture) await mkdir(output, { recursive: true });
const origin = "http://127.0.0.1:3528";
const browser = await chromium.launch({channel:"chrome"});
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3528"], {
  env:{...process.env,JWT_ACCESS_COOKIE:"postcard_test"}, windowsHide:true, stdio:"ignore"
});
const page = await browser.newPage({viewport:{width:1440,height:950}, reducedMotion:"no-preference"});
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.context().addCookies([{name:"postcard_test",value:"fixture",url:origin}]);
await page.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
const author = {type:"public",display:"Amara Okafor",username:"amara",clickable:true,is_verified_admin:true};
const post = {
  id:"garden", author_info:author, created_at:new Date(Date.now()-7200000).toISOString(),
  category:"mental_wellbeing", intent:"advice", is_anonymous:false, is_mine:true, is_saved:false,
  content:"I started taking a short walk before work. The quiet has made my mornings feel a little lighter. What helps you start the day?",
  allow_comments:true, comments_count:12, reactions:{love:16,me_too:7,mine:[]}
};
const long = "an_unusually_long_username_123";
const list = results => ({count:results.length,results,next:null,previous:null});
let attempts=0;
await page.route("**/*", async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin) return route.abort();
  if(!url.pathname.startsWith("/api/")) return route.continue();
  const path=url.pathname.replace("/api/proxy/","").replace(/\/$/,"");
  const reply=json=>route.fulfill({json,headers:{"x-ornder-access-for":"1800",...(path==="posts"?{"x-feed-seed":"a0000000-0000-4000-8000-000000000001"}:{})}});
  if(path==="accounts/me") return reply({id:"me",username:"reader",display_name:"Reader",is_email_verified:true});
  if(path==="accounts/me/stand-with") return reply(list(["amara",long].map(username=>({target:{id:username,username,is_private:false}}))));
  if(path.startsWith("accounts/profile/")) return reply({id:"author",username:path.split("/")[2],is_private:false,standing_with:true});
  if(route.request().method()!=="GET"){
    assert.equal(route.request().method(),"DELETE");
    attempts++;
    await delay(600);
    return route.fulfill({status:500,json:{detail:"Unable to archive this post."}});
  }
  const rows=Array.from({length:8},(_,i)=>({...post,id:String(i+1)}));
  if(path==="posts/explore/search") return reply({posts:list(rows),users:list([]),communities:list([])});
  if(path==="communities/garden") return reply({id:"c",slug:"garden",name:"Garden",viewer_role:"admin",is_member:true,member_count:5,admins:[]});
  if(path==="communities/garden/posts") return reply(list(rows.map(row=>({...row,community:"c",kind:"post",status:"approved",can_delete:true}))));
  if(path==="posts/1") return reply({...post,id:"1"});
  if(["posts","posts/mine","posts/saved"].includes(path)){
    const offset=url.searchParams.get("page")==="2"?30:0;
    return reply({...list(Array.from({length:30},(_,i)=>({...post,id:String(offset+i+1)}))),next:offset?null:"?page=2"});
  }
  if(path==="communities/hub") return reply({random_posts:[],suggested_communities:[],trending_articles:[]});
  return reply(list([]));
});
try {
  for(let i=0;i<80;i++){
    if(server.exitCode!==null) throw Error("Next server failed");
    if(await fetch(origin+"/home").catch(()=>null)) break;
    await delay(200);
  }
  const panel=page.getByRole("alertdialog");
  const scroll=()=>page.evaluate(()=>scrollY);
  async function measure(){
    const {width,height}=page.viewportSize();
    const box=await panel.boundingBox();
    const backdrop=await panel.locator("..").boundingBox();
    assert.deepEqual(backdrop,{x:0,y:0,width,height});
    assert(Math.abs(box.x+box.width/2-width/2)<1);
    assert(Math.abs(box.y+box.height/2-height/2)<1);
    assert(box.height<=height-30);
  }
  for(const path of ["/home","/my-posts","/saved","/profile","/category/mental-wellbeing","/post/1","/explore","/communities/garden"]){
    if(process.env.MODAL_ROUTES && !process.env.MODAL_ROUTES.split(",").includes(path)) continue;
    await page.setViewportSize({width:1440,height:950});
    await page.goto(origin+path,{waitUntil:"domcontentloaded"});
    if(path==="/explore") await page.getByPlaceholder("Search Ornder").first().fill("garden");
    const buttons=page.getByRole("button",{name:"More post actions"});
    await buttons.first().waitFor();
    await delay(500);
    if(path==="/home" && !before){
      await page.getByText("Load more posts",{exact:true}).evaluate(button => button.click());
      await buttons.nth(59).waitFor();
    }
    for(const [width,height] of [[1440,950],[360,640],[768,900],[1060,180]]){
      await page.setViewportSize({width,height});
      for(const theme of ["light","dark"]){
        await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
        const n=await buttons.count();
        assert(n>0);
        for(const i of new Set([0,Math.floor(n/2),n-1])){
          const trigger=buttons.nth(i);
          await trigger.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
          await trigger.click();
          const y=await scroll();
          await page.getByRole("menuitem",{name:/Delete/}).click();
          await panel.waitFor();
          if(capture && i===0 && width===1440 && theme==="light"){
            await page.screenshot({path:output+"/"+path.slice(1).replaceAll("/","-")+".png"});
            console.log(path,await panel.boundingBox(),await panel.locator("..").boundingBox());
          }
          if(!before){
            await measure();
            assert.equal(await scroll(),y);
            assert(await panel.getByText("Keep post").evaluate(el=>el===document.activeElement));
            if(i===0 && width===1440){
              await page.keyboard.press("Shift+Tab");
              assert(await panel.getByRole("button",{name:/Delete/}).evaluate(el=>el===document.activeElement));
              await page.setViewportSize({width:390,height:490});
              await measure();
              await page.setViewportSize({width,height});
            }
          }
          if(i===0 || before) await page.keyboard.press("Escape");
          else if(i===n-1) await page.mouse.click(3,3);
          else await panel.getByText("Keep post").click();
          await panel.waitFor({state:"hidden"});
          if(!before){
            assert.equal(await scroll(),y);
            assert(await trigger.evaluate(el=>el===document.activeElement));
          }
        }
      }
    }
    if(path==="/post/1" && !before){
      await page.setViewportSize({width:800,height:600});
      await buttons.first().evaluate(el=>{
        const parent=el.closest("article") || el.parentElement.parentElement;
        Object.assign(parent.style,{transform:"translateZ(0)",height:"160px",overflow:"auto"});
      });
      await buttons.first().click();
      await page.getByRole("menuitem",{name:/Delete/}).click();
      await measure();
      await panel.getByRole("button",{name:/Delete/}).click();
      await panel.getByText("Deleting...").waitFor();
      await page.keyboard.press("Escape");
      await panel.getByText("Delete post",{exact:true}).waitFor();
      assert.equal(attempts,1);
      await page.keyboard.press("Escape");
    }
    if(path==="/explore" && !before){
      await page.setViewportSize({width:1440,height:950});
      const sidebar=page.locator("aside").filter({has:page.getByPlaceholder("Search Ornder")});
      await sidebar.getByPlaceholder("Search Ornder").fill("garden");
      const trigger=sidebar.getByRole("button",{name:"More post actions"}).last();
      await trigger.click();
      await page.getByRole("menuitem",{name:/Delete/}).click();
      await measure();
      await page.keyboard.press("Escape");
      assert(await trigger.evaluate(el=>el===document.activeElement));
    }
    console.log("PASS",path);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.kill();
}
