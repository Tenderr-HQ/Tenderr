import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

export async function verifyEmailFlows(openContext, origin) {
  const desktop = await openContext(1280);
  const mobile = await openContext(375);
  const page = await desktop.newPage();
  const phone = await mobile.newPage();
  const errors = [];
  const waiting = p => p.getByText("Waiting for verification").waitFor();
  const success = p => p.locator("[data-sonner-toast]").filter({hasText:"Email verified successfully."});
  const link = name => origin + "/verify-email?token=" + name;
  let requests = 0;
  page.on("request", req => { if(req.url().endsWith("/api/proxy/accounts/me")) requests++; });
  for (const p of [page,phone]) p.on("pageerror",e=>errors.push(e.name));

  async function signIn(p,name,register=false) {
    await p.goto(origin+(register?"/signup":"/login"));
    if (register) {
      await p.fill("#fullName","Sample Reader");
      await p.fill("#username",name);
      await p.fill("#confirmPassword","Example123!");
    }
    await p.fill("#email",name+"@example.test");
    await p.fill("#password","Example123!");
    await p.locator("form button[type=submit]").last().click();
    await waiting(p);
    assert.equal(new URL(p.url()).pathname,"/verify-email");
    assert(!(await p.locator("body").innerText()).includes(name+"@example.test"));
  }

  await signIn(page,"laptop",true);
  const resend=page.getByRole("button",{name:"Resend verification email"});
  await resend.click();
  await page.getByRole("button",{name:/Resend in/}).waitFor();
  assert(await page.getByRole("button",{name:/Resend in/}).isDisabled());
  const other = await desktop.newPage();
  let leaks = 0;
  other.on("request",r=>{if(r.url().includes("/api/proxy/")&&!r.url().endsWith("/accounts/me")) leaks++;});
  for(const path of ["/home","/communities","/post/1","/user/river","/settings","/moderator/queue","/saved"]) {
    await other.goto(origin+path,{waitUntil:"domcontentloaded"});
    await waiting(other);
    assert.equal(await other.locator("[data-post-header]").count(),0);
  }
  assert.equal(leaks,0);
  await other.close();
  console.log("PASS registration, mask, resend cooldown, direct navigation and separate tab");
  await phone.goto(link("expired"));
  await phone.getByText("Go to login",{exact:true}).waitFor();
  await waiting(page);
  await phone.goto(link("laptop"));
  await phone.getByRole("heading",{name:"Email verified"}).waitFor();
  await phone.getByText("Go to login",{exact:true}).waitFor();
  assert(!(await mobile.cookies()).some(c=>c.name.startsWith("fixture_")));
  await page.waitForURL(origin+"/home",{timeout:40000});
  await page.getByRole("button",{name:"Account menu",exact:true}).waitFor();
  assert.equal(await success(page).count(),1);
  const after = requests;
  await delay(4500);
  assert.equal(requests,after);
  console.log("PASS expired link, phone verification without login, automatic laptop entry and polling stop");

  await signIn(phone,"same");
  await phone.reload();
  await waiting(phone);
  await phone.goto(link("different"));
  await waiting(phone);
  assert.equal(new URL(phone.url()).pathname,"/verify-email");
  await phone.goto(link("same"));
  await phone.waitForURL(origin+"/home");
  await phone.getByRole("button",{name:"Open account menu"}).waitFor();
  console.log("PASS unverified login, reload, mismatched identity and same-device verification");

  const third=await openContext(375);
  const tab=await third.newPage();
  await signIn(tab,"focus");
  let checks=0;
  tab.on("request",req=>{if(req.url().endsWith("/api/proxy/accounts/me")) checks++;});
  await tab.evaluate(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const fourth=await openContext(375);
  const clicker=await fourth.newPage();
  await clicker.goto(link("focus"));
  await clicker.getByRole("heading",{name:"Email verified"}).waitFor();
  await delay(30500);
  assert.equal(checks,0);
  await tab.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await tab.waitForURL(origin+"/home",{timeout:3500});
  console.log("PASS simulated hidden tab and immediate visibility/focus check");

  await signIn(clicker,"switcher");
  let afterLogout=0;
  await clicker.getByRole("button",{name:/switch accounts/}).click();
  await clicker.waitForURL(origin+"/login");
  clicker.on("request",req=>{if(req.url().endsWith("/api/proxy/accounts/me")) afterLogout++;});
  await delay(4500);
  assert.equal(afterLogout,0);
  assert(!(await fourth.cookies()).some(c=>c.name.startsWith("fixture_")));
  const trusted = await clicker.evaluate(async () => {
    const response = await fetch("/api/auth/oauth", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({provider:"google",id_token:"trusted-fixture"})
    });
    return (await response.json()).user?.is_email_verified;
  });
  assert.equal(trusted,true);
  await clicker.goto(origin+"/home");
  await clicker.getByRole("button",{name:"Open account menu"}).waitFor();
  assert.equal(await clicker.getByText("Waiting for verification").count(),0);
  console.log("PASS verified OAuth session after account switch");
  assert.deepEqual(errors,[]);
  await Promise.all([desktop,mobile,third,fourth].map(async c=>{
    await c.unrouteAll({behavior:"wait"});
    await c.close();
  }));
  console.log("PASS account switch clears pending cookies and stops polling");
}
