import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const origin = "https://ornder.fixture.invalid";
const host = "http://127.0.0.1:3514";
const server = spawn(process.execPath,["--require","./tests/email-upstream.cjs","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3514"],{
  windowsHide:true,stdio:"ignore",
  env:{...process.env,FRONTEND_URL:origin,EMAIL_SERVICE_SECRET:"fixture-secret",RESEND_API_KEY:"fixture-key",RESEND_FROM_EMAIL:"sender@example.invalid"}
});
try {
  for(let i=0;i<80;i++){
    if(server.exitCode!==null) throw Error("Fixture server stopped");
    if(await fetch(host).catch(()=>null))break;
    await delay(250);
  }
  const templates={
    "verify-email":{verifyUrl:origin+"/verify-email?token=fixture_token"},
    "password-reset":{resetUrl:origin+"/reset-password?token=fixture_token"},
    welcome:{appUrl:origin+"/home"},
    "login-alert":{ipAddress:"192.0.2.42",securityUrl:origin+"/settings/security/"},
    digest:{appUrl:origin,notifications:[{title:"Fixture",body:"Welcome",link:origin+"/home"}]},
    "moderation-action":{appUrl:origin,action:"Fixture action"},
  };
  for(const [type,props] of Object.entries(templates)){
    const response=await fetch(host+"/api/emails/send",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer fixture-secret"},
      body:JSON.stringify({type,to:"recipient@example.invalid",props:{...props,userName:"Fixture"}})});
    assert.equal(response.status,200,type);
    assert.equal((await response.json()).id,"mock-delivery");
    console.log("PASS",type);
  }
}finally{server.kill();}
