import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";

export async function measure(openContext,origin,trace){
  const context=await openContext(1280);
  const page=await context.newPage();
  const calls=[];
  page.on("request",r=>{if(r.url().includes("/api/"))calls.push(new URL(r.url()).pathname);});
  const signIn=async name=>{
    await page.goto(origin+"/login");
    await page.fill("#email",name+"@example.test");
    await page.fill("#password","Example123!");
    await page.locator("form button[type=submit]").last().click();
  };
  const stats=()=>[calls.filter(p=>p==="/api/proxy/accounts/me").length,
    trace().filter(p=>p==="/api/accounts/me/").length,calls.length,trace().length];
  await signIn("river");
  await page.waitForURL(origin+"/home");
  await page.getByRole("button",{name:"Account menu",exact:true}).waitFor();
  await delay(1000);
  const start=stats();
  console.log("bootstrap",start);
  for(const path of ["/saved","/my-posts","/notifications","/settings","/home"]){
    await page.locator('aside a[href="'+path+'"]:visible').first().click();
    await page.waitForURL(origin+path);
    await delay(600);
  }
  const end=stats();
  console.log("navigation",end.map((n,i)=>n-start[i]));
  assert.equal(end[0],start[0]);
  const dependencies=stats();
  for(const endpoint of ["communities/garden/join","communities/garden/leave","communities/garden/discussions/create","accounts/me/username"]){
    const status=await page.evaluate(async path=>(await fetch("/api/proxy/"+path,{
      method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
    })).status,endpoint);
    assert.equal(status,200);
  }
  assert.deepEqual(stats().map((n,i)=>n-dependencies[i]),[0,0,4,4]);
  console.log("verified write probes",stats().map((n,i)=>n-dependencies[i]));
  await context.clearCookies();
  await signIn("waiting");
  await page.getByText("Waiting for verification").waitFor();
  const pending=stats();
  for(let i=0;i<5;i++){
    await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await delay(250);
  }
  console.log("focus",stats().map((n,i)=>n-pending[i]));
  assert.deepEqual(stats().slice(0,2),pending.slice(0,2));
  let requests=0;
  await context.route("**/api/proxy/accounts/me",async route=>{
    requests++;
    if(requests===1) return route.fulfill({status:429,headers:{"Retry-After":"5"},json:{detail:"Slow down"}});
    return route.fallback();
  });
  await page.goto(origin+"/home");
  await page.getByText("Waiting to check your session").waitFor();
  await page.reload();
  await page.getByText("Waiting to check your session").waitFor();
  const other=await context.newPage();
  await other.goto(origin+"/saved");
  await other.getByText("Waiting to check your session").waitFor();
  assert.equal(requests,1);
  await other.close();
  await page.waitForURL(origin+"/verify-email");
  await page.getByText("Waiting for verification").waitFor();
  assert.equal(requests,2);
  console.log("PASS 429 cooldown across reload and second tab, safe recovery without a duplicate check");
  // Drive the actual mounted verification loop through a simulated hour.
  await page.clock.install();
  await page.reload();
  await page.getByText("Waiting for verification").waitFor();
  const initial=stats();
  for(let tick=1;tick<=120;tick++){
    const done=page.waitForResponse(r=>r.url().endsWith("/api/proxy/accounts/me"));
    await page.clock.fastForward(30000);
    await (await done).finished();
    await page.waitForFunction(()=>document.body.innerText.includes("Waiting for verification"));
    if(tick===4 || tick===120){
      const measured=stats().slice(0,2).map((n,i)=>n-initial[i]);
      assert.deepEqual(measured,[tick,tick]);
      console.log("PASS scheduled browser/upstream polls",tick,measured);
    }
  }
  let attempts=0;
  await page.route("**/api/proxy/accounts/me",route=>{
    attempts++;
    if(attempts===1) return route.abort("internetdisconnected");
    if(attempts===2) return route.fulfill({status:503,json:{}});
    if(attempts===3) return route.fallback();
    if(attempts===4) return route.fulfill({status:403,json:{}});
    return route.fulfill({status:401,headers:{"x-auth-session-expired":"true"},json:{}});
  });
  async function advance(ms,count){
    await page.clock.fastForward(ms);
    await delay(300);
    assert.equal(attempts,count);
  }
  await advance(30000,1);
  await advance(30000,2);
  await advance(45000,2);
  await advance(15000,3);
  await advance(30000,4);
  const retry=page.getByText("Check session again",{exact:true});
  await retry.waitFor();
  await advance(120000,4);
  await retry.click();
  await page.getByText("Go to login",{exact:true}).waitFor();
  await advance(120000,5);
  console.log("PASS network and 503 backoff, recovery, permanent denial, pending session expiration");
  await context.unrouteAll({behavior:"wait"});
  await context.close();
}
