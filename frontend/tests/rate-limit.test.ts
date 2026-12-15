import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { clearCachedMe, getCachedMe, getMe } from "../lib/api/accounts";
import { apiClient } from "../lib/api/client";
import { ApiError, toApiError, transientReadDelay } from "../lib/api/errors";
import { deadline, defer, rateScope, retrySeconds, verificationInterval } from "../lib/api/rate-limit";
import { accountChanged } from "../lib/api/session-client";

test("only transient read errors receive bounded backoff",()=>{
  for(const status of [400,401,403,404,409,422,429,501]){
    assert.equal(transientReadDelay(new ApiError({status,message:"stop"}),1,1000,2),null);
  }
  for(const status of [0,500,502,503,504]){
    const error=new ApiError({status,message:"retry",code:status ? "server" : "network"});
    assert.deepEqual([1,2,3].map(n=>transientReadDelay(error,n,1000,2)),[1000,2000,null]);
  }
});

const original = axios.defaults.adapter;
const start = Date.UTC(2026, 11, 15);
afterEach(() => { axios.defaults.adapter = original; clearCachedMe(); });
function response(config:InternalAxiosRequestConfig,id="a") {
  return {config,headers:{},status:200,statusText:"OK",data:{id,is_email_verified:true}};
}

test("integer, HTTP date and invalid cooldowns cannot be shortened",t=>{
  t.mock.timers.enable({apis:["Date"],now:start});
  for(const [value,seconds] of [["5",5],["60",60],["900",900],["3600",3600],
    [new Date(start+900000).toUTCString(),900],[undefined,60],["bad",60],["-1",60],["1.5",60],["",60]] as const){
    const scope="test:"+String(value);
    assert.equal(retrySeconds(value,start),seconds);
    defer(scope,seconds);
    defer(scope,1);
    assert.equal(deadline(scope),Date.now()+seconds*1000);
    t.mock.timers.tick(seconds*1000-1);
    assert.ok(deadline(scope));
    t.mock.timers.tick(1);
    assert.equal(deadline(scope),0);
  }
  assert.notEqual(rateScope("/api/auth/","login"),rateScope("/api/auth/","register"));
  assert.notEqual(rateScope("/other","a"),rateScope("/other","b"));
});

test("shared viewer, five-minute freshness, independent cancellation and account switch",async t=>{
  t.mock.timers.enable({apis:["Date"],now:start});
  let calls=0;
  axios.defaults.adapter=async config=>{calls++;return response(config);};
  const abort=new AbortController();
  const cancelled=getMe(abort.signal);
  abort.abort();
  await Promise.all([assert.rejects(cancelled),getCachedMe(),getMe(),getCachedMe()]);
  assert.equal(calls,1);
  t.mock.timers.tick(299999);
  await getCachedMe();
  assert.equal(calls,1);
  t.mock.timers.tick(1);
  await getCachedMe();
  assert.equal(calls,2);
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve;});
  axios.defaults.adapter=async config=>{await hold;return response(config,"old");};
  const stale=getMe();
  await new Promise(resolve=>setImmediate(resolve));
  accountChanged();
  clearCachedMe();
  axios.defaults.adapter=async config=>response(config,"new");
  release();
  await assert.rejects(stale);
  assert.equal((await getCachedMe()).id,"new");
});

test("network failure recovers without caching failure or replaying a mutation",async()=>{
  let attempts=0;
  axios.defaults.adapter=async config=>{attempts++;throw new AxiosError("offline","ERR_NETWORK",config);};
  await assert.rejects(getMe(),{status:0,code:"network"});
  axios.defaults.adapter=async config=>{attempts++;return response(config);};
  await getCachedMe();
  await Promise.all([apiClient.post("posts/abc/react",{type:"love"}),apiClient.post("posts/abc/react",{type:"love"})]);
  assert.equal(attempts,3);
  assert.equal(toApiError(new axios.CanceledError()).code,"cancelled");
});

test("simultaneous limits protect all user calls until the longest deadline",async t=>{
  t.mock.timers.enable({apis:["Date"],now:start});
  // A valid access lifetime enables shared rather than exclusive browser locks.
  axios.defaults.adapter=async config=>({...response(config),headers:{"x-ornder-access-for":"1800"}});
  await apiClient.get("posts");
  let calls=0;
  axios.defaults.adapter=async config=>{
    const n=++calls;
    await new Promise(resolve=>setTimeout(resolve,25));
    throw new AxiosError("busy","ERR_BAD_REQUEST",config,undefined,{
      ...response(config),status:429,headers:{"retry-after":n===1?"3600":"5"}
    });
  };
  await Promise.all([assert.rejects(getMe(),{status:429}),assert.rejects(apiClient.get("posts"),{status:429})]);
  assert.equal(calls,2);
  axios.defaults.adapter=async config=>{calls++;return response(config);};
  t.mock.timers.tick(3599999);
  await assert.rejects(apiClient.post("notifications/read-all"),{status:429});
  await assert.rejects(getCachedMe(),{status:429});
  assert.equal(calls,2);
  t.mock.timers.tick(1);
  await getCachedMe();
  assert.equal(calls,3);
});

test("a raw 429 with session headers blocks writes and never replays them",async t=>{
  t.mock.timers.enable({apis:["Date"],now:start});
  let calls=0;
  axios.defaults.adapter=async config=>{calls++;return response(config);};
  await assert.rejects(apiClient.get("accounts/me",{adapter:async config=>{
    throw new AxiosError("limited","ERR_BAD_REQUEST",config,undefined,{
      ...response(config),status:429,headers:{"x-auth-session-expired":"true","retry-after":"invalid"}
    });
  }}),{status:429,retryAfter:60});
  t.mock.timers.tick(59999);
  await assert.rejects(apiClient.post("notifications/read-all"),{status:429});
  t.mock.timers.tick(1);
  assert.equal(calls,0);
  await getCachedMe();
  assert.equal(calls,1);
});

test("pending verification interval budget under a fake clock",t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  let scheduled=0;
  const timer=setInterval(()=>scheduled++,verificationInterval);
  t.mock.timers.tick(120000);
  assert.equal(scheduled,4);
  t.mock.timers.tick(3480000);
  assert.equal(scheduled,120);
  clearInterval(timer);
});
