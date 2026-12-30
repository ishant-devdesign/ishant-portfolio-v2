import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const now = Date.now() / 1000;
const expires = Math.floor(now + 3600);
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = role => [encode({ alg: "HS256", typ: "JWT" }), encode({ sub: role, role: "authenticated", exp: expires }), "fixture-signature"].join(".");
const user = role => ({ id: role, email: `${role}@fixture.invalid`, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
const sessionCookie = role => "sb-127-auth-token=base64-" + encode({ access_token: token(role), refresh_token: "fixture-refresh", token_type: "bearer", expires_in: 3600, expires_at: expires, user: user(role) });
const date = "2026-01-01T00:00:00Z";
const project = (slug, status, tag) => ({ slug, title: slug, summary: "Project summary", status, featured: true, created_at: date, published_at: date, updated_at: date, project_tags: [{tags:{slug:tag}}], content_blocks: [] });
const blog = (slug, status, tag) => ({ slug, title: slug, excerpt: "Article summary", status, featured: true, created_at: date, published_at: date, updated_at: date, blog_tags: [{tags:{slug:tag}}], content_blocks: [] });

async function listen(server) {
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  return server.address().port;
}
function run(command,args,env) {
  return new Promise((resolve,reject)=>{
    const proc=spawn(command,args,{env,stdio:["ignore","pipe","pipe"]});
    let output="";
    proc.stdout.on("data",chunk=>{output+=chunk;});
    proc.stderr.on("data",chunk=>{output+=chunk;});
    proc.once("error",reject);
    proc.once("exit",code=>code===0?resolve(output):reject(new Error(output)));
  });
}

test("production HTML and Flight payloads exclude drafts for public/non-admin visitors; verified admin retains editor access", {timeout:240_000}, async t=>{
  const requests=[];
  const projects=[project("public-project","published","frontend"),project("secret-project-slug","draft","secret-project-tag")];
  const blogs=[blog("public-blog","published","accessibility"),blog("secret-blog-slug","draft","secret-blog-tag")];
  const database=createServer((req,res)=>{
    const url=new URL(req.url,"http://fixture.invalid");
    const table=url.pathname.split("/").pop();
    const auth=req.headers.authorization;
    res.setHeader("Content-Type","application/json");
    if(url.pathname==="/auth/v1/user"){
      const role=["admin","visitor"].find(role=>auth===`Bearer ${token(role)}`);
      if(!role){res.writeHead(401);res.end(JSON.stringify({message:"No user"}));return;}
      res.end(JSON.stringify(user(role)));return;
    }
    if(req.method!=="GET"){
      res.writeHead(405);res.end(JSON.stringify({message:"No fixture writes allowed"}));return;
    }
    if(table==="allowed_admins"){
      res.end(JSON.stringify(url.searchParams.get("email")==="eq.admin@fixture.invalid"?[{email:"admin@fixture.invalid",active:true}]:[]));return;
    }
    if(table==="tags"){res.end(JSON.stringify([{slug:"secret-project-tag"},{slug:"secret-blog-tag"}]));return;}
    if(table==="archive_blocks"){res.end(JSON.stringify([{id:"misc",title:"Miscellaneous",sort_order:0}]));return;}
    if(!["projects","blogs"].includes(table)){res.end("[]");return;}
    requests.push({table,status:url.searchParams.get("status"),slug:url.searchParams.get("slug")});
    let rows=table==="projects"?projects:blogs;
    const slug=url.searchParams.get("slug");
    if(slug) rows=rows.filter(row=>`eq.${row.slug}`===slug);
    // Return public AND draft rows despite eq.published to verify defense in depth.
    res.end(JSON.stringify(rows));
  });
  const dbPort=await listen(database);
  t.after(()=>new Promise(resolve=>database.close(resolve)));
  const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:`http://127.0.0.1:${dbPort}`,NEXT_PUBLIC_SUPABASE_ANON_KEY:"fixture-anon-key",SUPABASE_SERVICE_ROLE_KEY:"fixture-service-key",NEXT_PUBLIC_SITE_URL:"https://portfolio.example",NEXT_TELEMETRY_DISABLED:"1"};
  await run("npm",["run","build"],env);
  const reservation=createServer();
  const port=await listen(reservation);await new Promise(resolve=>reservation.close(resolve));
  const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env,stdio:["ignore","pipe","pipe"]});
  let output="";app.stdout.on("data",chunk=>{output+=chunk;});app.stderr.on("data",chunk=>{output+=chunk;});
  t.after(async()=>{if(app.exitCode===null&&app.signalCode===null){app.kill();await once(app,"exit");}});
  const origin=`http://127.0.0.1:${port}`;
  for(let i=0;i<100;i++){try{await fetch(origin+"/robots.txt");break;}catch{await delay(100);}}
  async function request(path,role,flight=false) {
    const response=await fetch(origin+path,{headers:{...(role?{cookie:sessionCookie(role)}:{}),...(flight?{RSC:"1"}:{})}});
    return {status:response.status,body:await response.text(),type:response.headers.get("content-type")};
  }
  const secret=/secret-(project|blog)-(slug|tag)/;
  for(const role of [null,"visitor"]){
    requests.length=0;
    for(const path of ["/projects","/blogs","/"]){
      for(const flight of [false,true]){
        const result=await request(path,role,flight);
        assert.equal(result.status,200,output);
        assert.doesNotMatch(result.body,secret);
        if(flight) assert.match(result.type,/text\/x-component/);
      }
    }
    for(const path of ["/projects/secret-project-slug","/blogs/secret-blog-slug"]){
      const result=await request(path,role);
      assert.equal(result.status,404,output);
      // Requested slug itself may be in Next routing payload. Tags/title metadata must not leak.
      assert.doesNotMatch(result.body,/secret-(project|blog)-tag/);
      assert.doesNotMatch(result.body,/<title>secret-/);
    }
    assert.ok(requests.length>0 && requests.every(req=>req.status==="eq.published"),JSON.stringify(requests));
    const publicDetail=await request("/projects/public-project",role);
    assert.equal(publicDetail.status,200);
    assert.doesNotMatch(publicDetail.body,secret);
  }
  requests.length=0;
  for(const [path,slug] of [["/projects","secret-project-slug"],["/blogs","secret-blog-slug"]]){
    const admin=await request(path,"admin");
    assert.equal(admin.status,200,output);
    assert.match(admin.body,new RegExp(slug));
    assert.match(admin.body,/Create a new (project|blog)/i);
    const flight=await request(path,"admin",true);
    assert.match(flight.body,new RegExp(slug));
    const draft=await request(path+"/"+slug,"admin");
    assert.equal(draft.status,200,output);
    assert.match(draft.body,/noindex/);
    assert.match(draft.body,/secret-(project|blog)-tag/);
  }
  assert.ok(requests.some(req=>!req.status),JSON.stringify(requests));
  // Ensure request-scoped memoized auth never serves a prior admin result to anonymous visitors.
  assert.doesNotMatch((await request("/projects",null,true)).body,secret);
  assert.doesNotMatch((await request("/blogs",null,true)).body,secret);
});
