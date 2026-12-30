import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

test("production metadata advertises one matching theme favicon and the assets render with correct colors", {timeout:60_000}, async (t)=>{
  // Test a real Next production response; no Supabase credentials are needed.
  const reservation=createServer();
  reservation.listen(0,"127.0.0.1");
  await once(reservation,"listening");
  const port=reservation.address().port;
  await new Promise(resolve=>reservation.close(resolve));
  const origin="http://127.0.0.1:"+port;
  const env={...process.env,NEXT_TELEMETRY_DISABLED:"1"};
  for(const key of ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY"])delete env[key];
  const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env,stdio:["ignore","pipe","pipe"]});
  let output="";
  app.stdout.on("data",data=>output+=data);
  app.stderr.on("data",data=>output+=data);
  t.after(async()=>{if(app.exitCode===null&&app.signalCode===null){app.kill();await once(app,"exit");}});
  let response;
  for(let i=0;i<50;i++){
    try{response=await fetch(origin);if(response.ok)break;}catch{}
    await delay(200);
  }
  assert.ok(response?.ok,output);
  assert.equal((await fetch(origin+"/favicon.ico")).status,200,"stable crawler fallback remains available");
  const manifest=await (await fetch(origin+"/site.webmanifest")).json();
  assert.ok(manifest.icons.some(icon=>icon.src==="/web-app-manifest-192x192.png"));
  assert.ok(manifest.icons.some(icon=>icon.src==="/web-app-manifest-512x512.png"));
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
  t.after(()=>browser.close());
  for(const mode of ["light","dark"]){
    const page=await browser.newPage({colorScheme:mode});
    // Deliver the real production HTML and assets while keeping all unrelated
    // client scripts/telemetry out of this narrow metadata regression.
    await page.route("**/*",route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    await page.goto(origin,{waitUntil:"domcontentloaded"});
    const result=await page.evaluate(async()=>{
      const links=[...document.querySelectorAll('link[rel="icon"]')].map(link=>({url:new URL(link.href).pathname,query:new URL(link.href).search,media:link.media,match:!link.media||matchMedia(link.media).matches}));
      const conditional=links.filter(link=>link.media);
      const chosen=conditional.filter(link=>link.match);
      const dominant=async src=>{
        const img=new Image();img.src=src;await img.decode();
        const canvas=document.createElement("canvas");canvas.width=96;canvas.height=96;
        const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,96,96);
        const pixels=ctx.getImageData(0,0,96,96).data;const colors={};
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i+3]!==255)continue;
          const k=Array.from(pixels.slice(i,i+3)).join(",");
          colors[k]=(colors[k]||0)+1;
        }
        return Object.entries(colors).sort((a,b)=>b[1]-a[1])[0][0];
      };
      const colors=await Promise.all([dominant(chosen[0].url+chosen[0].query),dominant("/favicon.svg?v=theme-2")]);
      return {links,chosen,colors,apple:document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href"),manifest:document.querySelector('link[rel="manifest"]')?.getAttribute("href"),shortcutCount:document.querySelectorAll('link[rel="shortcut icon"]').length};
    });
    assert.deepEqual(result.links.map(link=>link.url),["/favicon.ico","/favicon.svg","/favicon-light.ico","/favicon-dark.ico"]);
    assert.ok(result.links.every(link=>link.query==="?v=theme-2"),"new URL version invalidates prior favicon cache");
    assert.equal(result.chosen.length,1);
    assert.equal(result.chosen[0].url,"/favicon-"+mode+".ico");
    assert.deepEqual(result.colors,mode==="light"?["35,33,33","35,33,33"]:["220,222,222","220,222,222"]);
    assert.equal(result.shortcutCount,0);
    assert.equal(result.apple,"/apple-touch-icon.png");
    assert.equal(result.manifest,"/site.webmanifest");
    await page.close();
  }
});
