// Run after next build. All writes are intercepted in an isolated browser context.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3492";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3492"], {
  env: { ...process.env, JWT_ACCESS_COOKIE: "toast_test" }, windowsHide: true,
});
const browser = await chromium.launch({ channel: "chrome" }).catch(error => { server.kill(); throw error; });
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
page.setDefaultTimeout(12000);
page.setDefaultNavigationTimeout(30000);
await page.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
const errors = [];
page.on("pageerror", error => errors.push(error.message));

const go = path => page.goto(origin + path, { waitUntil: "networkidle" });
const cards = page.locator("[data-sonner-toast]:not([data-removed=true])");
const see = text => cards.filter({ hasText: text }).first().waitFor();
const submit = () => page.locator("form button[type=submit]").last().click();
const user = { id:"u", display_name:"River", username:"river", bio:"", is_email_verified:true };
let fail = true, offline = false;
await page.addInitScript(() => sessionStorage.setItem("ornder-initial-splash-completed","true"));
await page.route("**/api/**", async route => {
  const req = route.request(), path = new URL(req.url()).pathname;
  const reply = (json, status=200) => route.fulfill({ status, json });
  if (path.endsWith("/login")) return offline ? route.abort() : reply({detail:"<html>private</html>"},401);
  if (path.endsWith("/register")) return fail ? reply({username:["Username already taken."]},400) : reply({user,email_verification_required:true});
  if (path.endsWith("/token/verify")) return reply({},401);
  if (path.endsWith("/email/verify")) return reply({},fail ? 400 : 200);
  if (path.includes("/password/reset")) return reply({});
  if (path.endsWith("/accounts/me")) return reply(page.url().endsWith("/verify-email") ? {...user,is_email_verified:false} : user);
  if (path.endsWith("/settings/language")) {
    if (req.method()==="GET") return reply({language:"en"});
    await delay(650);
    return fail ? reply({},500) : reply({language:"fr"});
  }
  if (path.includes("/posts/") && req.method()==="POST") return fail ? reply({detail:"Please revise this post."},400) : reply({id:"p"});
  return reply({results:[],count:0,next:null});
});
try {
  for(let i=0;i<60;i++) {
    if(await fetch(origin+"/login").catch(()=>null)) break;
    await delay(250);
  }
  await go("/login");
  const form = page.locator("form").last();
  const height = (await form.boundingBox()).height;
  await submit();
  await see(/required/);
  await page.locator("#email:focus[aria-invalid=true]").waitFor();
  await submit();
  assert.equal(await cards.count(),1);
  assert.equal((await form.boundingBox()).height,height);
  assert(await page.locator('[aria-live="polite"] [data-sonner-toast]').count());
  for(const width of [320,360,375,390,414,640,768,1024,1280,1440,375]) {
    await page.setViewportSize({width,height:812});
    await page.waitForTimeout(450);
    const box = await cards.first().boundingBox();
    assert(box && box.x>=0 && box.x+box.width<=width,JSON.stringify({width,box}));
    assert(width<768 ? Math.abs(box.x-16)<2 && Math.abs(box.y-16)<2 && Math.abs(box.width-width+32)<2 :
      Math.abs(box.x+box.width-width+24)<2 && Math.abs(box.y+box.height-788)<2,JSON.stringify({width,box}));
    if (width===414) await submit();
  }
  console.log("Responsive geometry, validation, deduplication and live region passed");
  await submit();
  const close = page.getByRole("button",{name:"Dismiss notification"}).first();
  await close.focus();
  await page.keyboard.press("Enter");
  await cards.first().waitFor({state:"hidden"});
  await page.fill("#email","test@example.org");
  await page.fill("#password","Wrong123!");
  await submit(); await see(/Invalid email or password/);
  offline=true;
  await submit(); await see(/connection/);
  await page.fill("#email","");
  await submit(); await see(/required/);
  assert.equal(await cards.count(),3);
  await page.waitForTimeout(500);
  const stack = await cards.evaluateAll(items=>items.map(el=>el.getBoundingClientRect().toJSON()));
  assert(stack.every((rect,i)=>rect.left>=0 && rect.right<=375 && (i===0 || rect.top>=stack[i-1].bottom)));
  assert.equal(await form.locator('[role="alert"]').count(),0);
  await go("/signup");
  for (const [id,value] of Object.entries({fullName:"Test Person",username:"river",email:"test@example.org",password:"Strong123!",confirmPassword:"Mismatch1!"})) await page.fill("#"+id,value);
  await submit(); await see(/do not match/);
  await page.fill("#confirmPassword","Strong123!");
  await submit(); await see(/Username already taken/);
  fail=false; await submit(); await page.waitForURL("**/verify-email"); await see(/Account created/);
  await go("/forgot-password");
  await page.fill("#reset-email","test@example.org"); await submit(); await see(/If an account exists/);
  await go("/reset-password?token=fixture");
  await page.fill("#password","Strong123!");
  await page.fill("#confirmation","Other123!");
  await submit(); await see(/do not match/);
  await page.fill("#confirmation","Strong123!");
  await submit(); await see(/reset successfully/);
  await go("/verify-email?token=fixture"); await see(/verified successfully/);
  fail=true;
  await go("/verify-email?token=expired"); await see(/expired verification/);
  console.log("Authentication, navigation, network error and keyboard dismissal passed");
  await page.context().addCookies([{name:"toast_test",value:"fixture",url:origin}]);
  await go("/settings/language");
  const colors=[];
  for(const theme of ["light","dark"]) {
    await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
    await page.getByText("French",{exact:true}).click();
    await see(/Saving your changes/);
    await see(fail ? /Unable to save/ : /has been saved/);
    assert.equal(await cards.count(),1);
    colors.push(await cards.first().evaluate(el=>getComputedStyle(el).backgroundColor));
    fail=false;
  }
  assert.notEqual(colors[0],colors[1]);
  await go("/settings/edit-profile");
  await page.fill("#name","Changed");
  await page.getByRole("button",{name:"Save changes"}).click(); await see(/profile has been updated/);
  await go("/create-post");
  await page.locator("textarea").first().fill("Sharing a personal experience for the test.");
  await page.getByText("Select a category",{exact:true}).first().click();
  await page.getByRole("option").first().click();
  fail=true; await submit(); await see(/revise this post/);
  fail=false; await submit(); await see(/submitted successfully/);
  await page.waitForTimeout(400);
  assert(await cards.filter({hasText:/submitted successfully/}).evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert.deepEqual(errors,[]);
  console.log("Loading updates, themes, profile and publishing passed");
} finally {
  await browser.close();
  server.kill();
}
