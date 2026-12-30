import { test } from "node:test";
import assert from "node:assert/strict";
import { blogDraftKey, blogRevision, clearBlogDrafts, draftFields, readBlogDraft, removeBlogDraft, storeBlogDraft } from "../src/lib/blog-session-draft.ts";

function memoryStorage() {
  const entries = new Map();
  return { get length() { return entries.size; }, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key), key: index => [...entries.keys()][index] ?? null };
}

const original = {slug:"original",title:"Original",excerpt:"Original excerpt",tags:["react","css"],featured:false,status:"published",heroImage:"/cover.webp",publishedLabel:"30 Dec 2026",publishedAt:"",publishedAtIso:"",readingTime:"5 min",sections:[],contentBlocks:[{id:"one",type:"paragraph",data:{text:"Original body"}}]};

test("temporary storage scopes by signed-in user and immutable new/existing editor route", () => {
  const s=memoryStorage(), a=blogDraftKey("admin-a",null), b=blogDraftKey("admin-a","original"), c=blogDraftKey("admin-b","original");
  assert.notEqual(a,b);assert.notEqual(b,c);
  const edit={...original,title:"Unsaved title",heroImage:"https://example.com/public/cover.webp",tags:["react","new"],contentBlocks:[...original.contentBlocks,{id:"two",type:"code",data:{files:[{path:"App.tsx",code:"export default function App() {}"}]}}]};
  assert.equal(storeBlogDraft(s,b,blogRevision(original,false),draftFields(edit)).stored,true);
  assert.deepEqual(readBlogDraft(s,b).record.fields,draftFields(edit));
  assert.equal(readBlogDraft(s,a).record,null);assert.equal(readBlogDraft(s,c).record,null);
  removeBlogDraft(s,b);assert.equal(s.length,0);
});

test("server content revision detects changed article, not tag ordering or draft date serialization", () => {
  const base=blogRevision(original,false);
  assert.equal(blogRevision({...original,tags:["css","react"]},false),base);
  assert.notEqual(blogRevision({...original,excerpt:"Someone changed it"},false),base);
  assert.notEqual(blogRevision({...original,status:"draft"},false),base);
  assert.equal(blogRevision({...original,status:"draft",publishedLabel:""},false),blogRevision({...original,status:"draft"},false));
  assert.equal(blogRevision(original,true),"new");
});

test("retain text and valid media; exclude blob, data and signed secret references, including nested columns", () => {
  const s=memoryStorage(), key=blogDraftKey("admin",null);
  const edited={...original,heroImage:"blob:temporary-id",contentBlocks:[{id:"c",type:"columns-2",data:{left:[{id:"i",type:"image",data:{url:"https://example.com/storage/v1/object/sign/path?token=private-test",caption:"Keep me"}}],right:[{id:"j",type:"image",data:{url:"data:image/png;base64,big"}},{id:"k",type:"image",data:{url:"/public/cover.webp"}}]}}]};
  assert.equal(storeBlogDraft(s,key,"new",draftFields(edited)).omittedMedia,true);
  const record=readBlogDraft(s,key).record;
  assert.equal(record.omittedMedia,true);assert.equal(record.fields.heroImage,"");assert.equal(record.fields.contentBlocks[0].data.left[0].data.caption,"Keep me");
  assert.equal(record.fields.contentBlocks[0].data.left[0].data.url,"");assert.equal(record.fields.contentBlocks[0].data.right[1].data.url,"/public/cover.webp");
  assert.ok(!s.getItem(key).includes("private-test"));
  assert.equal(storeBlogDraft(s,key,"new",record.fields,true).omittedMedia,true);
});

test("storage denial, oversized drafts and corrupt records never crash, and retain previous safe revision", () => {
  const s=memoryStorage(), key=blogDraftKey("admin",null);
  assert.equal(storeBlogDraft(s,key,"new",draftFields(original)).stored,true);
  const old=s.getItem(key);
  assert.equal(storeBlogDraft(s,key,"new",draftFields({...original,excerpt:"x".repeat(900000)})).stored,false);
  assert.equal(s.getItem(key),old);
  assert.equal(storeBlogDraft(null,key,"new",draftFields(original)).stored,false);
  assert.equal(readBlogDraft(null,key).unavailable,true);
  const denied={...s,setItem(){throw Error("quota")}};
  assert.equal(storeBlogDraft(denied,key,"new",draftFields(original)).stored,false);
  s.setItem(key,JSON.stringify({version:1,base:"new",omittedMedia:false,fields:{title:42}}));
  assert.equal(readBlogDraft(s,key).record,null);
});

test("logout/session changes remove only blog recovery keys; preserve current allowed identity", () => {
  const s=memoryStorage(), a=blogDraftKey("a",null), b=blogDraftKey("b","original");
  s.setItem(a,"a");s.setItem(b,"b");s.setItem("cookie-preference","essential");
  clearBlogDrafts(s,"a");assert.equal(s.getItem(a),"a");assert.equal(s.getItem(b),null);
  clearBlogDrafts(s);assert.equal(s.getItem(a),null);assert.equal(s.getItem("cookie-preference"),"essential");
});
