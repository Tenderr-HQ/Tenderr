import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/auth/[...action]/route";
import { GET as proxy } from "../app/api/proxy/[...path]/route";
import { safeDestination } from "../lib/api/session-client";
import { accessName, refreshName, djangoUrl } from "../lib/server/session";

const origin = "https://web.example.test";
process.env.FRONTEND_URL = origin;
process.env.DJANGO_API_URL = "https://service.example.test/api/";
const original = global.fetch;
afterEach(() => { global.fetch = original; });

const fixture = (tag: string, seconds: number) =>
  ["fixture", Buffer.from(JSON.stringify({ exp: Math.floor(Date.now()/1000)+seconds, tag })).toString("base64url"),"fixture"].join(".");
const access = fixture("access", 1800);
const refresh = fixture("refresh", 1209600);
const pair = { access, refresh };
const user = { id:"1", email:"reader@example.test", username:"reader", display_name:"Reader", full_name:"Reader", is_verified_admin:false, is_profile_private:false, is_email_verified:true };
const old = accessName + "=previous; " + refreshName + "=existing";
const refreshOnly = refreshName + "=existing";
const json = (body: unknown,status=200) => Response.json(body,{status});
const invalid = () => json({code:"token_not_valid"},401);
const request = (method:string, cookie:string, body?:BodyInit, extra:Record<string,string>={}) =>
  new NextRequest(origin+"/api/mock?limit=3", {method, headers:{origin,cookie,"content-type":"application/json", ...extra},body});
const auth = (action:string, cookie="", headers={}) =>
  POST(request("POST",cookie,"{}",headers),{params:Promise.resolve({action:action.split("/")})});
const api = (req:NextRequest, path="accounts/me") => proxy(req,{params:Promise.resolve({path:path.split("/")})});

test("auth responses expose only approved user fields and HttpOnly cookies", async () => {
  for (const name of ["login","register","oauth"]) {
    global.fetch=async (url,init) => {
      assert.equal(new URL(String(url)).pathname,"/api/auth/"+name+"/");
      assert.equal(init?.redirect,"error");
      assert.equal(new Headers(init?.headers).has("authorization"),false);
      return json({...pair,user:{...user,extra:refresh},debug:pair},201);
    };
    const result=await auth(name,old);
    assert.deepEqual(await result.json(),{user,email_verification_required:false});
    assert.match(result.headers.get("cache-control")!,/no-store/);
    for (const [name,path,ttl] of [[accessName,"/",1800],[refreshName,"/api/",1209600]] as const) {
      const cookie=result.cookies.get(name)!;
      assert(cookie.httpOnly && cookie.path===path && !cookie.domain);
      assert(cookie.maxAge && cookie.maxAge<=ttl && cookie.maxAge>=ttl-3);
      assert.equal(cookie.sameSite,name===accessName?"lax":"strict");
      assert.equal(cookie.secure,process.env.NODE_ENV==="production");
    }
  }
});

test("credential rejection, recovery, verification and malformed successes never echo upstream fields",async()=>{
  let calls=0;
  global.fetch=async()=>{calls++;return json({...pair,detail:access},401);};
  const response=await auth("login",old);
  assert.equal(response.status,401);
  assert.equal(calls,1);
  assert.deepEqual(await response.json(),{detail:"Invalid email or password."});
  global.fetch=async()=>json({...pair,detail:"ok"});
  for(const action of ["email/verify","password/reset","password/reset/confirm","token/verify","email/resend"]) {
    assert.deepEqual(await (await auth(action,old)).json(),{success:true});
  }
  assert.equal((await auth("login")).status,502);
  global.fetch=async()=>new Response(null,{status:204});
  assert.equal((await auth("email/resend",old)).status,204);
});

test("missing access, rotation and concurrent restoration use one in-flight exchange",async()=>{
  let renewals=0;
  global.fetch=async(url,init)=>{
    if(String(url).endsWith("/auth/refresh/")){
      renewals++;
      assert.deepEqual(JSON.parse(String(init?.body)),{refresh:"existing"});
      await new Promise(resolve=>setTimeout(resolve,10));
      return json(pair);
    }
    assert.equal(new Headers(init?.headers).get("authorization"),"Bearer "+access);
    return json(user);
  };
  const results=await Promise.all(Array.from({length:5},()=>api(request("GET",refreshOnly))));
  assert.equal(renewals,1);
  for(const result of results){
    assert.equal(result.status,200);
    assert.equal(result.cookies.get(refreshName)?.value,refresh);
    assert.deepEqual(await result.json(),user);
  }
});

test("missing, invalid, revoked or expired credentials and temporary failures are distinct",async()=>{
  const missing=await api(request("GET",""));
  assert.equal(missing.headers.get("x-auth-session-expired"),"true");
  global.fetch=async()=>invalid();
  assert.equal((await api(request("GET",accessName+"=expired"))).status,401);
  for(const [index,make] of [
    ()=>json({detail:"Invalid or expired refresh token."},401),invalid,
    ()=>json({detail:"Unavailable"},503),()=>json({access:"malformed"}),
    ()=>{throw new DOMException("Timed out","TimeoutError");},
  ].entries()){
    global.fetch=async()=>make();
    const response=await api(request("GET",refreshOnly));
    assert.equal(response.status,index < 2 ? 401 : 503);
    assert.equal(response.cookies.getAll().length,0);
  }
});

test("bounded retry preserves JSON and multipart bytes, query and slash",async()=>{
  for(const [method,path] of [["PATCH","accounts/me"],["POST","posts/create"],["PUT","settings/privacy"],["DELETE","posts/1"],["POST","posts/1/comments/create"],["POST","communities/garden/posts/create"],["POST","accounts/me/avatar"]]){
    const multipart = path.includes("communities") || path.includes("avatar");
    const type=multipart?"multipart/form-data; boundary=fixture":"application/json";
    const body=multipart?"--fixture\r\nContent-Disposition: form-data; name=\"media\"; filename=\"demo.mp4\"\r\n\r\nsample\r\n--fixture--\r\n":'{"content":"sample"}';
    let calls=0;
    global.fetch=async(url,init)=>{
      if(String(url).endsWith("/auth/refresh/"))return json(pair);
      if (String(url).endsWith("/accounts/me/") && (init?.method ?? "GET") === "GET") return json(user);
      calls++;
      assert.equal(String(url),"https://service.example.test/api/"+path+"/?limit=3");
      assert.equal(init?.method,method);
      assert.equal(init?.redirect,"manual");
      const headers=new Headers(init?.headers);
      assert.equal(headers.has("cookie"),false);
      assert.equal(headers.get("content-type"),type);
      assert.equal(headers.get("authorization"),calls===1?"Bearer previous":"Bearer "+access);
      assert.equal(await new Response(init?.body).text(),body);
      return calls===1?invalid():json({ok:true});
    };
    const result=await api(request(method,old,body,{"content-type":type,authorization:"ignored"}),path);
    assert.equal(result.status,200);
    assert.equal(calls,2);
  }
});

test("no replay on ambiguous failure, redirects or unrelated 401",async()=>{
  for(const [status,expected] of [[0,502],[302,502],[500,500],[401,401]]){
    let calls=0;
    global.fetch=async url=>{if(String(url).endsWith("/accounts/me/"))return json(user);calls++;if(!status)throw new Error();return json({detail:"Rejected"},status);};
    const result=await api(request("POST",old,"{}"),"posts/create");
    assert.equal(calls,1);
    assert.equal(result.status,expected);
    assert(!result.headers.has("x-auth-session-expired"));
  }
  global.fetch=async()=>new Response("invalid",{headers:{"content-type":"text/html"}});
  assert.equal((await api(request("GET",old))).status,502);
});

test("logout uses the rotated pair, reports upstream failure and deletes both paths",async()=>{
  global.fetch=async(url,init)=>{
    if(String(url).endsWith("/auth/refresh/")) return json(pair);
    if(new Headers(init?.headers).get("authorization")==="Bearer previous")return invalid();
    assert.deepEqual(JSON.parse(String(init?.body)),{refresh});
    return json({detail:"ok"});
  };
  for(const accepted of [true,false]){
    if(!accepted) global.fetch=async()=>{throw new Error();};
    const result=await auth("logout",old);
    assert.deepEqual(await result.json(),{localLogout:true,upstreamAccepted:accepted});
    assert.equal(result.cookies.get(accessName)?.path,"/");
    assert.equal(result.cookies.get(refreshName)?.path,"/api/");
    assert(result.cookies.getAll().every(c=>c.maxAge===0));
  }
});

test("same-origin policy, namespace, redirect destinations and limits",async()=>{
  global.fetch=async()=>{throw new Error("unreachable");};
  for(const headers of [{origin:"https://other.example.test"},{"sec-fetch-site":"cross-site"}] as Record<string,string>[]){
    assert.equal((await auth("login","",headers)).status,403);
    assert.equal((await api(request("PATCH",old,"{}",headers))).status,403);
  }
  for(const path of ["auth/login","api/accounts","posts/..","posts/%2f","unknown"]) {
    assert.equal((await api(request("GET",old),path)).status,404);
  }
  assert.equal((await api(request("POST",old,"x".repeat(2100000)))).status,413);
  for(const value of ["//outside.test","https://outside.test","/%2Foutside.test","/home/..","/api/proxy"]) assert.equal(safeDestination(value),"/home");
  assert.equal(safeDestination("/communities/posts/1?community=garden&kind=post&next=other"),"/communities/posts/1?community=garden&kind=post");
  assert.equal(safeDestination("/moderator/queue"),"/moderator/queue");
  assert.equal(djangoUrl("accounts/me").pathname,"/api/accounts/me/");
});

test("access-only renewal preserves the original refresh deadline, and a second rejection ends the request",async()=>{
  let attempts=0, renewals=0;
  global.fetch=async url=>{
    if(String(url).endsWith("/auth/refresh/")) {
      renewals++;
      return json({access});
    }
    if (String(url).endsWith("/accounts/me/")) return json(user);
    attempts++;
    return invalid();
  };
  const result=await api(request("POST",old,"{}"),"communities/garden/join");
  assert.equal(result.status,401);
  assert.equal(attempts,2);
  assert.equal(renewals,1);
  const explicit=await auth("refresh",refreshOnly);
  assert(explicit.cookies.get(accessName));
  assert.equal(explicit.cookies.get(refreshName),undefined);
  assert.deepEqual(await explicit.json(),{success:true});
});

test("valid access forwards once, strips upstream cookies and controls caching",async()=>{
  let calls=0;
  global.fetch=async()=>{
    calls++;
    return Response.json(user,{headers:{"set-cookie":"discard=fixture","content-encoding":"gzip","cache-control":"public","x-private":"hidden"}});
  };
  const result=await api(request("GET",old));
  assert.equal(calls,1);
  assert.match(result.headers.get("cache-control")!,/no-store/);
  for(const field of ["set-cookie","content-encoding","content-length","x-private"])assert.equal(result.headers.has(field),false);
  assert.deepEqual(await result.json(),user);
});

test("session verification and resend recover without an access cookie",async()=>{
  global.fetch=async(url,init)=>{
    if(String(url).endsWith("/auth/refresh/"))return json(pair);
    if(String(url).endsWith("/auth/token/verify/")){
      assert.deepEqual(JSON.parse(String(init?.body)),{token:access});
      return json({});
    }
    assert.equal(new Headers(init?.headers).get("authorization"),"Bearer "+access);
    return new Response(null,{status:204});
  };
  const checked=await auth("token/verify",refreshOnly);
  assert.equal(checked.status,200);
  assert.equal(checked.cookies.get(refreshName)?.value,refresh);
  assert.equal((await auth("email/resend",refreshOnly)).status,204);
});

test("invalid or absent server configuration fails closed",()=>{
  const originalUrl=process.env.DJANGO_API_URL;
  try {
    delete process.env.DJANGO_API_URL;
    assert.throws(()=>djangoUrl("accounts/me"));
    for(const value of ["not a URL","https://service.example.test/api/api","https://service.example.test/path?bad=true"]){
      process.env.DJANGO_API_URL=value;
      assert.throws(()=>djangoUrl("accounts/me"));
    }
  } finally { process.env.DJANGO_API_URL=originalUrl; }
});

test("FormData retry preserves generated boundaries and binary files for avatars, posts and articles", async () => {
  for (const [path, field, kind, type] of [
    ["accounts/me/avatar", "avatar", "", "image/png"],
    ["communities/garden/posts/create", "media", "post", "video/mp4"],
    ["communities/garden/posts/create", "media", "article", "image/png"],
  ]) {
    const form = new FormData();
    if (kind) form.set("kind", kind);
    if (kind === "article") form.set("title", "Sample");
    const bytes = new Uint8Array([0, 255, 13, 10, 128, 1]);
    form.set(field, new Blob([bytes], { type }), type === "image/png" ? "image.png" : "video.mp4");
    const incoming = new NextRequest(origin + "/api/mock", {
      method: "POST", headers: { origin, cookie: old }, body: form,
    });
    const boundary = incoming.headers.get("content-type");
    assert.match(boundary!, /^multipart\/form-data; boundary=/);
    const expected = await incoming.clone().arrayBuffer();
    let sends = 0;
    global.fetch = async (url, init) => {
      if (String(url).endsWith("/auth/refresh/")) return json(pair);
      if (String(url).endsWith("/accounts/me/")) return json(user);
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("content-type"), boundary);
      const raw = await new Response(init?.body).arrayBuffer();
      assert.deepEqual(raw, expected);
      const parsed = await new Response(raw, { headers }).formData();
      const file = parsed.get(field);
      assert(file instanceof Blob);
      assert.equal(file.type, type);
      assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
      if (kind) assert.equal(parsed.get("kind"), kind);
      return ++sends === 1 ? invalid() : json({ ok: true });
    };
    assert.equal((await api(incoming, path)).status, 200);
    assert.equal(sends, 2);
  }
});

test("unverified sessions can check status but cannot read protected data or mutate even their own profile", async () => {
  const pending = { ...user, is_email_verified: false };
  let dataRequests = 0;
  global.fetch = async (url, init) => {
    if (!String(url).includes("/accounts/me/") || (init?.method ?? "GET") !== "GET") dataRequests++;
    return json(pending);
  };
  assert.equal((await api(request("GET", old))).status, 200);
  for (const [method, path] of [["GET","posts"],["GET","communities/hub"],["PATCH","accounts/me"],["POST","posts/create"],["GET","notifications"],["GET","moderation/flags"]]) {
    const result = await api(request(method, old), path);
    assert.equal(result.status, 403);
    assert.equal(result.headers.get("x-ornder-verification-required"), "true");
  }
  assert.equal(dataRequests, 0);
  global.fetch = async () => json({id:"unknown"});
  assert.equal((await api(request("GET", old), "posts")).status, 502);
});

test("rate limits pass through and a public verification link never creates a session", async () => {
  global.fetch = async () => Response.json({detail:"Wait"}, {status:429,headers:{"Retry-After":"125"}});
  assert.equal((await api(request("GET",accessName+"=limited"))).headers.get("retry-after"),"125");
  assert.equal((await auth("email/resend",old)).headers.get("retry-after"),"125");
  global.fetch = async () => json({detail:"Email verified.", ...pair});
  const result = await auth("email/verify");
  assert.deepEqual(await result.json(), {success:true});
  assert.equal(result.cookies.getAll().length,0);
});

test("expired access refreshes before fetching an authenticated notification count",async()=>{
  const calls:string[]=[];
  global.fetch=async(url,init)=>{
    const path=new URL(String(url)).pathname;
    calls.push(path);
    if(path==="/api/auth/refresh/")return json(pair);
    if(new Headers(init?.headers).get("authorization")!=="Bearer "+access)return invalid();
    if(path==="/api/accounts/me/")return json(user);
    assert.equal(path,"/api/notifications/unread-count/");
    return json({count:7});
  };
  const result=await api(request("GET",old),"notifications/unread-count");
  assert.deepEqual(await result.json(),{count:7});
  assert.equal(calls.filter(path=>path.endsWith("/refresh/")).length,1);
  assert.match(result.headers.get("cache-control")!,/no-store/);
});

test("refresh, auth and non-JSON upstream throttles retain cooldown without clearing credentials", async()=>{
  const date=new Date(Date.now()+3600000).toUTCString();
  let calls=0;
  global.fetch=async()=>{
    calls++;
    return new Response("busy",{status:429,headers:{"Retry-After":date}});
  };
  for(const result of [await api(request("GET",refreshName+"=limited-refresh")),await auth("login"),await api(request("GET",accessName+"=date-limit"))]){
    assert.equal(result.status,429);
    assert.ok(Number(result.headers.get("retry-after"))>=3599);
    assert.equal(result.cookies.getAll().length,0);
    assert.equal(result.headers.has("x-auth-session-expired"),false);
  }
  assert.equal(calls,3);
  assert.equal((await auth("refresh", refreshName+"=limited-refresh")).status,429);
  const blocked=await api(request("POST",accessName+"=date-limit","{}"),"notifications/read-all");
  assert.equal(blocked.status,429);
  assert.equal(calls,3);
});

test("server authorization batches concurrent calls by access credential and rechecks the next request",async()=>{
  const checks:string[]=[];
  global.fetch=async(url,init)=>{
    if(new URL(String(url)).pathname==="/api/accounts/me/"){
      checks.push(new Headers(init?.headers).get("authorization")!);
      return json(user);
    }
    return json({});
  };
  const read=(id:string)=>api(request("GET",accessName+"="+id),"posts");
  await Promise.all([read("A"),read("A"),read("B"),read("B")]);
  assert.deepEqual(checks.sort(),["Bearer A","Bearer B"]);
  await read("A");
  assert.equal(checks.length,3);
});

test("Django verification denial remains a 403 for exact permission-protected endpoints",async()=>{
  global.fetch=async()=>json({detail:"Please verify your email address to continue."},403);
  for(const path of ["notifications/read-all","communities/garden/join","communities/garden/leave",
    "communities/garden/discussions/create","accounts/me/username"]){
    const result=await api(request("POST",old,"{}"),path);
    assert.equal(result.status,403);
    assert.equal(result.headers.get("x-ornder-verification-required"),"true");
  }
});

test("notification proxy removes anonymous actor side channels", async () => {
  global.fetch = async url => String(url).includes("/accounts/me/") ? json(user) : json({
    count: 1, results: [{ id: 1, type: "comment", target_is_anonymous: false,
      actor_info: { type: "public", username: "canary" }, actor_id: "canary",
      body: "@canary", masked_title: "canary replied", link: "/user/canary" }],
  });
  const result = await api(request("GET",old),"notifications");
  assert.equal(result.status,200);
  const page = await result.json();
  assert.equal(page.results[0].actor_info.type,"anonymous");
  assert.doesNotMatch(JSON.stringify(page),/canary/);
});

test("historical authors are removed from proxy results including nested replies and letters", async () => {
  const identity = {type:"public",username:"canary",avatar_url:"/canary.png",clickable:true};
  const item = {is_anonymous:true,author_info:identity,author_id:"canary",content:"fixture",relationship:"canary",author_uuid:"canary",legacy_profile:identity,reactions:{love:1,me_too:0,mine:[],users:[identity]}};
  for (const path of ["posts", "posts/saved", "posts/explore/search", "communities/hub", "communities/discussions/1/messages", "posts/letters/inbox"]) {
    global.fetch = async url => String(url).includes("/accounts/me/") ? json(user) : json({
      results:[{...item,replies:[item]}, {is_sender_anonymous:true,sender_info:identity,sender_id:"canary",post_preview:{id:"p",snippet:"ok",sender:identity}}],
    });
    const response = await api(request("GET",old),path);
    assert.equal(response.status,200);
    const result = await response.json();
    assert.doesNotMatch(JSON.stringify(result),/canary/);
    assert.equal(result.results[0].replies[0].author_info.clickable,false);
    assert.equal(result.results[1].sender_info.username,null);
    assert.deepEqual(result.results[1].post_preview,{id:"p",snippet:"ok"});
    assert.deepEqual(result.results[0].reactions,{love:1,me_too:0,mine:[]});
  }
});

test("profile proxy denies private stubs, missing profiles and unverified subroutes without identity data", async () => {
  const path = "accounts/profile/forest";
  const profile = { id: "b", username: "forest", display_name: "Canary", bio: "Hidden", is_private: true };
  let calls = 0;
  for (const [status, data] of [[403, profile], [404, profile], [200, profile],
    [200, {...profile, is_private: undefined}], [200, {...profile, is_private: false, has_blocked_me: true}],
    [200, {...profile, is_private: false, username: "wrong"}]] as const) {
    global.fetch = async url => {
      if (String(url).endsWith("/accounts/me/")) return json(user);
      calls++;
      return json(data, status);
    };
    const response = await api(request("GET", old), path);
    assert.equal(response.status, 404);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.deepEqual(await response.json(), {detail: "Profile not available"});
  }
  const before = calls;
  let listReads = 0;
  global.fetch = async url => {
    if (String(url).endsWith("/accounts/me/")) return json(user);
    calls++;
    if (String(url).endsWith("/posts/")) listReads++;
    return json(profile);
  };
  assert.equal((await api(request("GET", old), path+"/posts")).status, 404);
  assert.equal(listReads, 0);
  assert.equal((await api(request("GET", old), path+"/unverified")).status, 404);
  assert.equal((await api(request("GET", ""), path)).status, 401);
  assert.equal(calls, before + 1); // One privacy preflight and zero list calls.
  global.fetch = async url => String(url).endsWith("/accounts/me/") ? json(user) : json({...profile, is_private:false});
  const response = await api(request("GET", old), path);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).username, "forest");
});

test("private relationship and discovery payloads cannot return profile data", async () => {
  const hidden = {id:"hidden", username:"canary", avatar_url:"/canary", bio:"canary", is_private:true};
  const visible = {id:"public", username:"sky", is_private:false};
  const list = {count:2,results:[hidden,visible]};
  for (const [path, data] of [
    ["accounts/me/stand-with", {results:[{target:hidden},{target:visible}]}],
    ["accounts/me/companions", {results:[{peer:hidden},{peer:visible}]}],
    ["accounts/me/companions/pending", {results:[{peer:hidden},{peer:visible}]}],
    ["posts/explore/search", {users:list}],
    ["posts/explore/users", {users:list.results}],
    ["accounts/search", list],
  ] as const) {
    global.fetch = async url => new URL(String(url)).pathname === "/api/accounts/me/" ? json(user) : json(data);
    const response = await api(request("GET", old), path);
    assert.equal(response.status,200);
    const body = await response.text();
    assert.doesNotMatch(body,/canary/);
    assert.match(body,/sky/);
  }
});

test("private blocked accounts retain only the handle required to unblock", async () => {
  global.fetch = async url => String(url).endsWith("/accounts/me/") ? json(user) :
    json({results:[{blocked:{username:"forest", is_private:true, bio:"hidden", avatar_url:"/hidden"}}]});
  const response = await api(request("GET", old), "accounts/blocks");
  assert.deepEqual((await response.json()).results[0].blocked,{username:"forest",is_private:true});
});

test("profile posts reject unsafe pagination and omit anonymous or restricted rows",async()=>{
  const row={id:"r",is_mine:false,is_anonymous:false,author_info:{type:"public",username:"forest",clickable:true}};
  for(const unsafe of [false,true]){
    global.fetch=async url=>{
      if(String(url).endsWith("/accounts/me/")) return json(user);
      if(String(url).endsWith("/forest/")) return json({id:"f",username:"forest",is_private:false});
      return json({next:unsafe?"https://other.test/api/accounts/profile/forest/posts/?page=2":"?page=2",
        results:[row,{...row,is_anonymous:true},{...row,is_flagged:true},{...row,is_removed:true}]});
    };
    const response=await api(request("GET",old),"accounts/profile/forest/posts");
    assert.equal(response.status,unsafe?502:200);
    if(!unsafe) assert.deepEqual((await response.json()).results,[row]);
  }
});

test("logout-all requires trusted origin and confirmed upstream success before clearing cookies",async()=>{
  assert.equal((await auth("logout-all",old,{origin:"https://other.test"})).status,403);
  for(const status of [503,429,200]){
    global.fetch=async (url,init)=>{
      assert.equal(new URL(String(url)).pathname,"/api/auth/logout-all/");
      assert.equal(new Headers(init?.headers).get("authorization"),"Bearer previous");
      assert.deepEqual(JSON.parse(String(init?.body)),{});
      return json({detail:"fixture"},status);
    };
    const result=await auth("logout-all",old);
    assert.equal(result.status,status);
    for(const name of [accessName,refreshName]){
      assert.equal(result.cookies.get(name)?.value,status===200?"":undefined);
    }
  }
});
