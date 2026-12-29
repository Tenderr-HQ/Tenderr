import { chromium } from "playwright-core";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3509";
const paths = execFileSync("git", ["ls-files", "app/*page.tsx"], {encoding:"utf8"}).trim().split(/\r?\n/)
  .map(file => file.replace(/^app/, "").replace(/\/\([^)]+\)/g,"").replace(/\/page.tsx$/,"")
    .replace("[type]", "post").replace("[id]", "00000000-0000-4000-8000-000000000001")
    .replace(/\[\w+\]/,"river") || "/");
const browser = await chromium.launch({channel:"chrome"});
const server = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3509"],
  {env:{...process.env,DJANGO_API_URL:"https://fixture.invalid"},windowsHide:true,stdio:"ignore"});
const failures=[];
let checks=0;
try {
  for(let i=0;i<80;i++){
    if(await fetch(origin).catch(()=>null)) break;
    await delay(250);
  }
  const page = await browser.newPage();
  page.setDefaultTimeout(9000);
  await page.addInitScript(()=>sessionStorage.setItem("ornder-initial-splash-completed","true"));
  page.on("pageerror",error=>failures.push([page.url(),error.name]));
  const feedSeed = crypto.randomUUID();
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(!url.pathname.startsWith("/api/"))return route.continue();
    const reply=json=>route.fulfill({json});
    if(url.pathname.endsWith("/accounts/me"))return reply({id:"1",username:"river",display_name:"River",is_email_verified:true});
    if(url.pathname==="/api/proxy/posts"){
      const number=Number(url.searchParams.get("page") || 1);
      const post=id=>({id,content:"Post "+id,category:"life",intent:"advice",is_anonymous:true,
        author_info:{type:"anonymous"},reactions:{love:0,me_too:0,mine:[]},created_at:new Date().toISOString()});
      if (number > 1) assert.equal(url.searchParams.get("seed"), feedSeed);
      const next = new URL(url);
      next.searchParams.set("page", String(number + 1));
      return route.fulfill({
        headers: number === 1 ? { "X-Feed-Seed": feedSeed } : {},
        json: {
          count: 3,
          next: number < 4 ? next.href : null,
          results: number===1?[post("a")]:number===2?[post("a"),post("b")]:number===3?[post("b")]:[post("c")],
        },
      });
    }
    if(url.pathname.endsWith("/letters/inbox")){
      const second=url.searchParams.get("page")==="2";
      const letter=id=>({id,content:"Letter "+id,is_read:true,created_at:new Date().toISOString()});
      return reply({count:2,next:second?null:"next",results:second?[letter("a"),letter("b")]:[letter("a")]});
    }
    if(url.pathname.endsWith("/communities/hub"))return reply({random_posts:[],trending_articles:[],suggested_communities:[]});
    return route.fulfill({status:404,json:{detail:"Fixture unavailable"}});
  });
  const selected = process.argv.slice(2);
  const a11y = process.env.AUDIT_AXE === "1";
  for(const path of selected.length ? selected : ["/letters",...paths.filter(path=>path!=="/letters")]){
    try{
      await page.goto(origin+path,{waitUntil:"load"});
      await delay(240);
      if(path==="/home"){
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        await page.getByText("Post b",{exact:true}).waitFor();
        assert.equal(await page.getByText("Post a",{exact:true}).count(),1);
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        const more=page.getByRole("button",{name:"Load more posts"});
        await more.waitFor();
        await delay(350);
        assert(await more.isVisible());
        await more.click();
        await page.getByText("Post c",{exact:true}).waitFor();
        console.log("PASS feed pagination");
      }
      if(path==="/letters"){
        await page.getByText("Load older letters").click();
        await page.getByText("Letter b",{exact:true}).waitFor();
        assert.equal(await page.getByText("Letter a",{exact:true}).count(),1);
        console.log("PASS letter pagination");
      }
      if(new URL(page.url()).pathname!==path)console.log("redirect",path,new URL(page.url()).pathname);
      if(a11y) {
        await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"});
        const issues=await page.evaluate(async()=>{
          const report=await window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa","wcag22aa"]}});
          return report.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target[0],v.nodes[0].failureSummary]);
        });
        console.log("axe",path,JSON.stringify(issues));
        checks++;
        continue;
      }
      for(const width of [320,360,375,390,414,768,1024,1280,1440]){
        await page.setViewportSize({width,height:width>=1024?540:810});

        for(const theme of ["light","dark"]){
          let overflow=await page.evaluate(async theme=>{
            document.documentElement.dataset.theme=theme;
            await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
            return document.documentElement.scrollWidth-innerWidth;
          },theme);
          if(overflow>1){
            console.log("initial overflow",path,width,theme,overflow);
            await delay(600);
            overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          }
          if(overflow>1)failures.push([path,width,theme,overflow]);
          checks++;
        }
      }
    }catch(error){failures.push([path,error.message.slice(0,100)]);}
  }
  console.log({checks, failures});
  assert.deepEqual(failures,[]);
}finally{server.kill();await browser.close();}
