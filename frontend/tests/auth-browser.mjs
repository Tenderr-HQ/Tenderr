// Browser HTTPS origin is mapped to the local production server. Only Django is mocked.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measure } from "./rate-browser.mjs";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { verifyEmailFlows } from "./verification.mjs";
import { chromium } from "playwright-core";

const port=process.argv.includes("--measure") ? "3496" : "3497";
const local="http://127.0.0.1:"+port;
const origin="https://ornder.fixture.invalid";
const directory=mkdtempSync(join(tmpdir(),"ornder-counts-"));
const file=join(directory,"requests");
const server=spawn(process.execPath,["--require","./tests/auth-upstream.cjs","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",port],{
  env:{...process.env,ORNDER_TEST_COUNTS:file,FRONTEND_URL:origin,DJANGO_API_URL:"https://django.fixture.invalid",JWT_ACCESS_COOKIE:"fixture_access",JWT_REFRESH_COOKIE:"fixture_refresh"},
  windowsHide:true,stdio:"ignore"
});
let browser;
try {
  for(let i=0;i<60;i++) {
    if(server.exitCode!==null) throw Error("Fixture server stopped");
    if(await fetch(local+"/login").catch(()=>null)) break;
    await delay(200);
  }
  browser=await chromium.launch({channel:"chrome"});
  async function openContext(width) {
    const context=await browser.newContext({viewport:{width,height:850}});
    context.setDefaultTimeout(12000);
    await context.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      const headers=await route.request().allHeaders();
      const response=await route.fetch({url:local+url.pathname+url.search,headers,maxRedirects:0});
      await route.fulfill({response});
    });
    return context;
  }
  if (process.argv.includes("--measure")) {
    await measure(openContext,origin,()=>readFileSync(file,"utf8").trim().split("\n"));
  } else if (process.argv.includes("--verification")) {
    await verifyEmailFlows(openContext, origin);
  } else for(const width of [375,1280]) {
    const context=await openContext(width);
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.name));
    const menu=page.getByRole("button",{name:width<768?"Open account menu":"Account menu",exact:true});
    const login=async (name,password)=>{
      await page.fill("#email",name+"@example.test");
      await page.fill("#password",password);
      const result=page.waitForResponse(r=>r.url().endsWith("/api/auth/login"));
      await page.locator("form button[type=submit]").last().click();
      const response=await result;
      assert(!(await response.text()).includes("fixture."));
      return response.status();
    };
    await page.goto(origin+"/saved");
    await page.waitForURL("**/login?next=*");
    assert.equal(await login("river","Wrong123!"),400);
    assert.equal(await login("river","Example123!"),200);
    await page.waitForURL(origin+"/saved");
    await menu.waitFor();
    const cookies=await context.cookies(origin+"/api/proxy/accounts/me/");
    const session=cookies.filter(c=>c.name.startsWith("fixture_"));
    assert.equal(session.length,2);
    assert(session.every(c=>c.secure && c.httpOnly));
    assert(!await page.evaluate(()=>[document.cookie,JSON.stringify(localStorage),JSON.stringify(sessionStorage),document.documentElement.innerHTML].join("").includes("fixture.")));
    await context.clearCookies({name:"fixture_access"});
    await page.reload();
    await menu.waitFor();
    assert((await context.cookies(origin)).some(c=>c.name==="fixture_access"));
    const other=await context.newPage();
    await other.goto(origin+"/home");
    await other.getByRole("button",{name:/account menu/i}).first().waitFor();
    await menu.click();
    await page.getByText("Log out",{exact:true}).click();
    await page.waitForURL(origin+"/login");
    await other.waitForURL("**/login?next=*");
    assert(!(await context.cookies(origin+"/api/")).some(c=>c.name.startsWith("fixture_")));
    await other.close();
    await page.goto(origin+"/login?next="+encodeURIComponent("//outside.invalid"));
    assert.equal(await login("sky","Example123!"),200);
    await page.waitForURL(origin+"/home");
    await menu.click();
    await page.getByText("@sky",{exact:true}).filter({visible:true}).first().waitFor();
    assert.equal(await page.getByText("@river",{exact:true}).count(),0);
    const sibling=await context.newPage();
    await sibling.goto(origin+"/home");
    await sibling.getByRole("button",{name:/account menu/i}).first().waitFor();
    await page.goto(origin+"/settings/account-security");
    await page.getByRole("button",{name:"Log out of all devices",exact:true}).click();
    await page.getByRole("dialog").getByRole("button",{name:"Log out of all devices",exact:true}).click();
    await page.waitForURL(origin+"/login");
    await sibling.waitForURL("**/login?next=*");
    assert(!(await context.cookies(origin+"/api/")).some(c=>c.name.startsWith("fixture_")));
    await page.goBack();
    await page.waitForURL("**/login?next=*");
    assert.equal(await page.getByText("@sky",{exact:true}).count(),0);
    await sibling.close();
    console.log("PASS logout-all cookie clearing, cross-tab and history",width);
    await page.goto(origin+"/login");
    assert.equal(await login("deactivation","Example123!"),200);
    await page.waitForURL(origin+"/home");
    await menu.waitFor();
    const state=await page.evaluate(async()=>{
      const response=await fetch("/api/proxy/accounts/me/deactivate",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      return [response.status,(await fetch("/api/proxy/accounts/me")).status];
    });
    assert.deepEqual(state,[200,401]);
    console.log("PASS controlled deactivation API and denial",width);
    assert.deepEqual(errors,[]);
    await context.unrouteAll({behavior:"wait"});
    await context.close();
    console.log("PASS protected navigation, login, cookie scope, restoration, cross-tab logout and account switch",width);
  }
} finally {
  await browser?.close();
  server.kill();
  rmSync(directory,{recursive:true,force:true});
}