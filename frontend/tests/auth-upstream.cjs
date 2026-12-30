// Loaded only by the isolated production browser test. No real Django or email calls.
const upstream = "https://django.fixture.invalid";
if (process.env.DJANGO_API_URL !== upstream) throw Error("Missing fixture origin");
const original = global.fetch;
const fixture = (id, kind, ttl) => ["fixture", Buffer.from(JSON.stringify({id,kind,exp:Math.floor(Date.now()/1000)+ttl})).toString("base64url"), "fixture"].join(".");
const pending = new Set(["waiting", "same", "different", "focus", "switcher"]);
const user = id => ({id,username:id,display_name:id,full_name:id,email:id+"@example.test",is_email_verified:!pending.has(id),is_profile_private:false,is_verified_admin:false,is_staff:false});
const pair = id => ({access:fixture(id,"access",1800),refresh:fixture(id,"refresh",1209600)});
const owners = new Map();
function issue(id) {
  const tokens=pair(id);
  owners.set(tokens.access,id);
  owners.set(tokens.refresh,id);
  return tokens;
}
global.fetch = async (url,init) => {
  const target = new URL(url instanceof Request ? url.url : url);
  if(target.origin!==upstream) {
    if(target.hostname==="127.0.0.1" || target.hostname==="localhost") return original(url,init);
    throw Error("External calls are disabled");
  }
  const path=target.pathname;
  if (process.env.ORNDER_TEST_COUNTS) {
    process.getBuiltinModule("node:fs").appendFileSync(process.env.ORNDER_TEST_COUNTS,path+"\n");
  }
  const data=init?.body ? JSON.parse(Buffer.from(init.body).toString("utf8")) : {};
  const token=new Headers(init?.headers).get("authorization")?.slice(7);
  const id=owners.get(token);
  if(path==="/api/auth/oauth/" && data.id_token==="trusted-fixture") {
    return Response.json({user:user("trusted"),...issue("trusted")});
  }
  if(path==="/api/auth/register/") {
    const name=data.email.split("@")[0];
    pending.add(name);
    return Response.json({user:user(name),email_verification_required:true,...issue(name)});
  }
  if(path==="/api/auth/email/verify/") {
    if(!pending.delete(data.token))return Response.json({detail:"Invalid or expired token."},{status:400});
    return Response.json({detail:"Email verified."});
  }
  if(path==="/api/auth/email/resend/" && id) return new Response(null,{status:204});
  if(path==="/api/auth/login/") {
    if(data.password!=="Example123!") return Response.json({detail:"Invalid email or password."},{status:400});
    const name=data.email.split("@")[0];
    return Response.json({user:user(name),...issue(name)});
  }
  if(path==="/api/auth/refresh/") {
    const owner=owners.get(data.refresh);
    if(!owner) return Response.json({detail:"Invalid or expired refresh token."},{status:401});
    owners.delete(data.refresh);
    return Response.json(issue(owner));
  }
  if(path==="/api/auth/logout/") {
    owners.delete(data.refresh);
    return Response.json({detail:"Logged out."});
  }
  if(path==="/api/auth/token/verify/" && owners.has(data.token)) return Response.json({});
  if(!id) return Response.json({code:"token_not_valid"},{status:401});
  if(path==="/api/auth/logout-all/" || path==="/api/accounts/me/deactivate/"){
    if (init.method !== "POST" || "installation_id" in data) return Response.json({}, {status:400});
    for(const [credential,owner] of owners) if(owner===id) owners.delete(credential);
    return Response.json({detail:"Confirmed"});
  }
  if(path==="/api/accounts/me/") return Response.json(user(id));
  return Response.json({count:0,next:null,results:[]});
};
