if(process.env.RESEND_API_KEY!=="fixture-key")throw Error("Run only with fixture configuration");
const original=global.fetch;
global.fetch=async (url,init)=>{
  const target=new URL(url instanceof Request ? url.url : url);
  if(target.hostname==="127.0.0.1")return original(url,init);
  if(target.hostname!=="api.resend.com")throw Error("External requests disabled");
  const payload=JSON.parse(init.body);
  if(!payload.html.includes("OrnderLogo.png") || !payload.html.includes("Fixture") || payload.html.includes("fixture-secret"))throw Error("Invalid email");
  return Response.json({id:"mock-delivery"});
};
