import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3512";
const browser = await chromium.launch({channel:"chrome"});
const server = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3512"],
  {env:{...process.env,DJANGO_API_URL:"https://fixture.invalid"},windowsHide:true,stdio:"ignore"});
const errors=[];
try {
  for(let i=0;i<80;i++){
    if(await fetch(origin).catch(()=>null)) break;
    await delay(250);
  }
  const page = await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(15000);
  await page.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
  page.on("pageerror",error=>errors.push(error.name));
  const now = new Date().toISOString();
  const preferences={
    "settings/privacy":{is_profile_private:false,allow_profile_views:true,show_in_search:true},
    "settings/security":{two_factor_enabled:false,login_alerts:false},
    "settings/appearance":{theme:"light",font_size:"medium",reduce_motion:false},
    "settings/data-storage":{auto_save_drafts:false,keep_anonymous_history:false,delete_scheduled_at:null,export_requested_at:null},
  };
  let blocked=true,staff=false,verified=true;
  const actions=[];
  let queueReads=0;
  await page.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(!url.pathname.startsWith("/api/"))return route.continue();
    const path=url.pathname.replace("/api/proxy/","");
    const reply=json=>route.fulfill({json});
    const list=results=>reply({results,count:results.length,next:null});
    if(req.method()!=="GET")actions.push([path,req.method()]);
    if(path==="accounts/me")return reply({id:"1",username:"river",email:"river@example.invalid",display_name:"River",is_email_verified:verified,is_staff:staff});
    if(path==="accounts/me/sessions")return list([{id:"s",device_type:"Fixture device",created_at:now,is_active:true}]);
    if(path==="accounts/blocks")return list(blocked?[{id:1,blocked:{username:"forest"}}]:[]);
    if(path==="accounts/forest/block"){blocked=false;return reply({blocked});}
    if(path==="communities/hub")return reply({random_posts:[],trending_articles:[],suggested_communities:[]});
    if(Object.hasOwn(preferences,path)){
      if(req.method()==="PATCH")Object.assign(preferences[path],req.postDataJSON());
      return reply(preferences[path]);
    }
    if(path==="settings/data-storage/export")return reply({export_requested_at:now});
    if(path==="settings/data-storage/delete")return reply({delete_scheduled_at:req.method()==="DELETE"?null:now});
    if(path.startsWith("moderation/queue/"))queueReads++;
    if(path==="moderation/queue/flags")return list([{id:"flag",object_id:"p",source:"manual",content_type:"post",reason:"Fixture flag",severity:"medium",created_at:now}]);
    if(path==="moderation/queue/reports")return list([{id:"report",object_id:"q",content_type:"post",reason:"spam",created_at:now}]);
    if(path==="moderation/content/post/p/status")return reply({status:req.postDataJSON().status});
    if(path==="posts" && url.searchParams.get("category")==="career")return list([{id:"fixture",category:"career",is_anonymous:true,author_info:{type:"public",username:"hidden-canary",display:"hidden-canary"},created_at:now,content:"Career fixture",intent:"advice",reactions:{love:0,me_too:0,mine:[]}}]);
    return list([]);
  });
  const go=path=>page.goto(origin+path);
  const button=name=>page.getByRole("button",{name,exact:true}).first();
  const see=text=>page.getByText(text,{exact:true}).first().waitFor();
  await go("/settings/account-security");
  await see("river@example.invalid");
  await go("/settings/active-sessions");
  await see("Fixture device");
  await go("/settings/privacy");
  await page.getByRole("switch",{name:"Private account"}).click();
  page.once("dialog",dialog=>dialog.accept());
  await button("Unblock").click();
  await see("No blocked accounts.");
  assert(preferences["settings/privacy"].is_profile_private);
  await go("/settings/security");
  await page.getByRole("switch",{name:"New login alerts"}).click();
  await delay(400);
  assert(preferences["settings/security"].login_alerts);
  await go("/settings/appearance");
  await page.getByRole("switch",{name:"Reduce motion"}).click();
  await delay(400);
  assert(preferences["settings/appearance"].reduce_motion);
  console.log("PASS email, sessions, unblock, privacy, login alerts and reduced motion");
  await go("/settings/data-storage");
  await button("Request my data").click();
  await page.getByText(/Last export request/).waitFor();
  await button("Schedule account deletion").click();
  await page.fill("#confirm-username","different");
  assert(await button("Confirm deletion").isDisabled());
  await page.fill("#confirm-username","river");
  await button("Confirm deletion").click();
  await button("Cancel deletion request").click();
  await button("Schedule account deletion").waitFor();
  assert.equal(actions.filter(([name])=>name.endsWith("/delete")).length,2);
  console.log("PASS export request, username check, schedule and cancel");
  await go("/category/career");
  await see("Career fixture");
  assert(!await page.locator("body").innerText().then(value=>value.includes("hidden-canary")));
  await page.getByRole("combobox").selectOption("popular");
  await page.getByLabel("Search loaded posts").fill("missing");
  await see("No matching discussions found.");
  console.log("PASS category, search, sort and anonymity");
  await go("/home");
  const nav=page.locator(".ornder-sidebar-frame nav").first().locator("..");
  await button("Collapse sidebar").waitFor();
  assert(await nav.evaluate(el=>el.scrollHeight<=el.clientHeight));
  await button("Collapse sidebar").click();
  await page.setViewportSize({width:1024,height:400});
  await delay(450);
  assert(await nav.evaluate(el=>{el.scrollTop=100;return el.scrollTop>0;}));
  await button("Create a post").click();
  const dialog=page.getByRole("dialog",{name:"Create a post"});
  await dialog.waitFor();
  await page.keyboard.press("Shift+Tab");
  assert(await dialog.evaluate(el=>el.contains(document.activeElement)));
  await page.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  assert(await button("Create a post").evaluate(el=>el===document.activeElement));
  console.log("PASS sidebar scroll, modal keyboard containment and focus return");
  await go("/moderator/queue");
  await page.waitForURL("**/home");
  staff=true;
  await go("/moderator/queue/flags");
  await see("Fixture flag");
  assert.equal(queueReads,2);
  await button("Remove").click();
  assert(await button("Confirm decision").isDisabled());
  await page.getByPlaceholder("Add an audit note").fill("Fixture");
  await button("Confirm decision").click();
  await page.getByRole("alertdialog").waitFor({state:"hidden"});
  assert.equal(actions.filter(([name])=>name.endsWith("/status")).length,1);
  await go("/moderator/queue/reports");
  await button("Approve").click();
  await page.keyboard.press("Escape");
  await page.getByRole("alertdialog").waitFor({state:"hidden"});
  verified=false;
  await go("/moderator/queue");
  await page.waitForURL("**/verify-email*");
  assert.deepEqual(errors,[]);
  console.log("PASS role gates, reports, required moderation notes, removal and dismissal");
}finally{server.kill();await browser.close();}
