import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const origin = "https://portfolio-drafts.test";
const prefix = "portfolio:blog-draft:v1:";

test("actual blog shell recovers scoped edits across navigation and reload, guards revisions, and clears on save/session end", async () => {
  const bundle = await build({
    stdin: {
      contents: `
        import React, {useState} from "react";
        import {createRoot} from "react-dom/client";
        import {BlogDetailShell} from "@/components/blogs/blog-detail-shell";
        import {AdminSessionProvider,useAdminSession} from "@/components/admin/admin-session-provider";
        import {createEmptyBlog} from "@/lib/editor";
        const path=location.pathname;
        const isNew=path==="/blogs/new";
        const slug=path.split("/").pop();
        const newer=new URLSearchParams(location.search).has("newer");
        const initial=isNew?createEmptyBlog():{...createEmptyBlog(),slug,title:newer?"Remote changed":"Original article",excerpt:"Server excerpt",tags:["react"],status:"published",heroImage:"/cover.webp",contentBlocks:[{id:"server",type:"paragraph",data:{text:"Server body"}}]};
        function Controls({setRole}){
          const {toggleViewMode,viewMode}=useAdminSession();
          return <div><button onClick={toggleViewMode}>Toggle preview</button><span data-testid="mode">{viewMode}</span>
            <button onClick={()=>setRole("public")}>Mock logout</button><button onClick={()=>setRole("admin-b")}>Switch admin</button></div>;
        }
        function App(){
          const [role,setRole]=useState(()=>sessionStorage.getItem("fixture-role")||"admin-a");
          function update(next){sessionStorage.setItem("fixture-role",next);setRole(next);}
          const admin=role!=="public";
          return <AdminSessionProvider initialAdmin={{isAllowedAdmin:admin,authEnabled:true,user:admin?{id:role,email:role+"@fixture.invalid"}:null}}>
            <Controls setRole={update}/>
            {path.startsWith("/blogs/")?<BlogDetailShell blog={initial} nextBlog={null} tagSuggestions={[]} isNew={isNew}/>:<a href="/blogs/new">New blog</a>}
          </AdminSessionProvider>;
        }
        createRoot(document.getElementById("root")).render(<App/>);
      `,
      resolveDir: process.cwd(), loader: "tsx",
    },
    bundle: true, write: false, format: "iife", platform: "browser", jsx: "automatic",
    tsconfig: "tsconfig.json",
    plugins: [{name:"draft-test-ui-adapters",setup(plugin){
      const adapters={
        "next/link":'export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}',
        "@/components/motion/reveal-in-view":'export function RevealInView({children}){return <>{children}</>}',
        "@/components/nav/side-nav-rail":'export function SideNavRail(){return null}',
        "@/components/ui/hero-media-preview":'export function HeroMediaPreview(){return null}',
        "@/components/content/next-entry-card":'export function NextEntryCard(){return null}',
        "@/components/content/meta-tile":'export function MetaTile({children}){return <div>{children}</div>}',
        "@/components/content/article-ai-bar":'export function ArticleAITools(){return null}',
        "@/components/reader/article-reader":'export function ArticleReader(){return null}',
        "@/components/content/block-renderer":'export function BlockRenderer({blocks}){return <p>{blocks.map(b=>b.data.text).join(" ")}</p>}',
        "@/components/editor/block-editor":'export function BlockEditor({blocks,onChange}){return <div><button onClick={()=>onChange([...blocks,{id:"native-code",type:"code",data:{files:[{path:"App.tsx",code:"export default function App(){}"}],showPreview:true}}])}>Add sample block</button><span data-testid="block-count">{blocks.length}</span></div>}',
        "@/components/editor/media-asset-field":'export function MediaAssetField({value,onChange}){return <input aria-label="Cover URL" value={value} onChange={e=>onChange(e.target.value)}/>}',
        "@/components/editor/tag-selector":'export function TagSelector({value,onChange}){return <input aria-label="Tags" value={value.join(",")} onChange={e=>onChange(e.target.value.split(","))}/>}',
        "@/components/editor/published-date-picker":'export function PublishedDatePicker({value,onChange}){return <input value={value} onChange={e=>onChange(e.target.value)}/>}',
        "@/components/ui/confirm-dialog":'export function useConfirm(){return async()=>true}',
      };
      plugin.onResolve({filter:/.*/},args=>{
        if (args.path in adapters) return {path:args.path,namespace:"draft-adapters"};
        if (args.path==="../layout/client-effects" && args.importer.endsWith("admin-session-provider.tsx"))return {path:"fixture-client-effects",namespace:"draft-adapters"};
      });
      plugin.onLoad({filter:/.*/,namespace:"draft-adapters"},args=>({contents:adapters[args.path]||'export function ClientEffects(){return null}',loader:"tsx",resolveDir:process.cwd()}));
    }}],
  });
  const browser=await chromium.launch({executablePath:process.env.CODE_LAB_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
  const context=await browser.newContext();
  const api=[];
  await context.route("**/*",async route=>{
    const url=route.request().url();
    if(url===origin+"/fixture.js") return route.fulfill({status:200,contentType:"application/javascript",body:bundle.outputFiles[0].text});
    if(url.startsWith(origin+"/api/admin/blogs")){
      const body=route.request().postDataJSON();
      api.push({url,method:route.request().method(),body});
      return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true,slug:body.title==="New session draft"?"new-session-draft":body.title==="Renamed article"?"renamed-article":"original"})});
    }
    if(url.startsWith(origin+"/")) return route.fulfill({status:200,contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/fixture.js"></script>'});
    return route.abort();
  });
  const page=await context.newPage();
  const keys=()=>page.evaluate(p=>Object.keys(sessionStorage).filter(k=>k.startsWith(p)),prefix);
  const title=()=>page.getByPlaceholder("Blog title");
  const checkTitle=async text=>{await page.waitForFunction(text=>document.querySelector('textarea[placeholder="Blog title"]')?.value===text,text);};
  try{
    await page.goto(origin+"/blogs/new");
    await title().fill("New session draft");
    await page.getByPlaceholder("Blog excerpt").fill("Unsaved excerpt");
    await page.getByLabel("Tags").fill("react,typescript");
    await page.getByLabel("Cover URL").fill("https://example.com/cover.webp");
    await page.getByRole("button",{name:"Add sample block"}).click();
    assert.equal((await keys()).length,1);
    await page.reload();await checkTitle("New session draft");
    assert.equal(await page.getByPlaceholder("Blog excerpt").inputValue(),"Unsaved excerpt");
    assert.equal(await page.getByLabel("Tags").inputValue(),"react,typescript");
    assert.equal(await page.getByLabel("Cover URL").inputValue(),"https://example.com/cover.webp");
    assert.equal(await page.getByTestId("block-count").textContent(),"1");
    await page.getByText("Recovered unsaved edits.",{exact:false}).waitFor();
    await page.goto(origin+"/blogs");
    await page.goto(origin+"/blogs/new");await checkTitle("New session draft");
    const fresh=await context.newPage(); await fresh.goto(origin+"/blogs/new");
    await fresh.waitForSelector('textarea[placeholder="Blog title"]');
    assert.equal(await fresh.getByPlaceholder("Blog title").inputValue(),"");await fresh.close();
    await page.getByRole("button",{name:"Save draft",exact:true}).click();
    await page.waitForURL(origin+"/blogs/new-session-draft");
    assert.equal((await keys()).length,0);
    assert.equal(api[0].method,"POST");assert.equal(api[0].body.status,"draft");assert.equal(api[0].body.contentBlocks[0].type,"code");

    await page.goto(origin+"/blogs/original");
    await title().fill("Renamed article");
    await page.reload();await checkTitle("Renamed article");
    await page.getByRole("button",{name:"Publish",exact:true}).click();
    await page.waitForURL(origin+"/blogs/renamed-article");
    assert.equal(api[1].url,origin+"/api/admin/blogs/original");
    assert.equal(api[1].body.status,"published");assert.equal((await keys()).length,0);

    await page.goto(origin+"/blogs/original");
    await title().fill("Older unsaved edit");
    await page.goto(origin+"/blogs/original?newer=1");await checkTitle("Remote changed");
    await page.getByText("An unsaved draft exists",{exact:false}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Publish",exact:true}).isDisabled(),true);
    await page.getByRole("button",{name:"Restore older draft"}).click();await checkTitle("Older unsaved edit");
    assert.equal(api.length,2);
    await page.getByRole("button",{name:"Discard recovery"}).click();await checkTitle("Remote changed");
    assert.equal((await keys()).length,0);

    await page.goto(origin+"/blogs/new");
    await title().fill("Admin A private draft");
    await page.getByRole("button",{name:"Toggle preview"}).click();
    assert.equal(await title().count(),0);
    await page.getByRole("button",{name:"Mock logout"}).click();
    await page.waitForFunction(p=>!Object.keys(sessionStorage).some(k=>k.startsWith(p)),prefix);
    await page.getByRole("button",{name:"Switch admin"}).click();
    // The user switch stays in public mode until admin preview is explicitly enabled.
    await page.getByRole("button",{name:"Toggle preview"}).click();await checkTitle("");
    assert.equal((await keys()).length,0);
  } finally { await context.close();await browser.close(); }
});
