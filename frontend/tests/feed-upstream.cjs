const original = global.fetch;
const upstream = "https://feed.fixture.invalid";
if (process.env.DJANGO_API_URL !== upstream) throw Error("Missing fixture origin");
let seed;
let expired = true;
global.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== upstream) return original(input, init);
  if (url.pathname === "/api/accounts/me/") return Response.json({id:"me",is_email_verified:true});
  if (url.pathname === "/api/auth/refresh/") {
    const payload = Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+1800})).toString("base64url");
    return Response.json({access:"fake."+payload+".fake"});
  }
  if (url.pathname !== "/api/posts/") throw Error("Unexpected upstream path");
  const page = Number(url.searchParams.get("page") || 1);
  if (page === 1) seed = crypto.randomUUID();
  if (page > 1 && url.searchParams.get("seed") !== seed) throw Error("Seed mismatch");
  if (page === 2 && expired) {
    expired = false;
    return Response.json({code:"token_not_valid"},{status:401});
  }
  const next = new URL(url);
  next.searchParams.set("page", String(page+1));
  if (url.searchParams.has("unsafe")) next.host = "other.invalid";
  const results = Array.from({length:5},(_,i)=>({
    id:String(page*10-i),content:"Fixture row "+(page*10-i),created_at:new Date().toISOString(),
    author_info:{type:"public",display:"Amara",username:"amara",clickable:true},category:"mental_health",
    intent:"advice",allow_comments:true,comments_count:0,reactions:{love:0,me_too:0,mine:[]}
  }));
  return Response.json({count:15,results,next:page<3?next.href:null,previous:null},
    {headers:{"X-Untrusted":"hidden",...(page===1?{"X-Feed-Seed":seed}:{})}});
};
