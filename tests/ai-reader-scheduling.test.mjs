import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import vm from "node:vm";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await wait(10);}throw Error("timed out");}
test("AI worker serializes synthesis, skips canceled jobs, and preserves long passages",async()=>{
 const result=await build({entryPoints:["src/lib/reader/kokoro.worker.ts"],bundle:true,write:false,format:"iife",plugins:[{name:"fake-kokoro",setup(p){
 p.onResolve({filter:/^kokoro-js$/},()=>({path:"mock",namespace:"fake"}));
 p.onLoad({filter:/.*/,namespace:"fake"},()=>({loader:"js",contents:`
 export const KokoroTTS={async from_pretrained(){return {async generate(text){
  metrics.active++;metrics.peak=Math.max(metrics.peak,metrics.active);metrics.texts.push(text);
  await new Promise(resolve=>setTimeout(resolve,25));metrics.active--;
  return {audio:new Float32Array([.1,.2,-.1]),sampling_rate:24000,toWav:()=>new ArrayBuffer(50)};
 }}}};
 `}));
 }}]});
 const messages=[];const metrics={active:0,peak:0,texts:[]};const self={navigator:{},postMessage:m=>messages.push(m)};
 vm.runInNewContext(result.outputFiles[0].text,{self,metrics,setTimeout,console});
 await self.onmessage({data:{type:"load"}});
 assert.ok(messages.some(m=>m.type==="ready"));
 const text=Array.from({length:90},(_,i)=>"word"+i).join(" ");
 self.onmessage({data:{type:"generate",id:1,text,voice:"test"}});
 self.onmessage({data:{type:"generate",id:2,text:"Canceled pending passage",voice:"test"}});
 self.onmessage({data:{type:"cancel",id:2}});
 self.onmessage({data:{type:"generate",id:3,text:"Final spoken passage.",voice:"test"}});
 await until(()=>messages.some(m=>m.type==="audio"&&m.id===3));
 const audio=messages.find(m=>m.type==="audio"&&m.id===1);
 assert.ok(audio);
 assert.equal(metrics.peak,1);
 assert.ok(!metrics.texts.includes("Canceled pending passage"));
 assert.ok(!messages.some(m=>m.id===2));
 const chunks=metrics.texts.slice(0,-1);
 assert.equal(chunks.join(" "),text);
 assert.ok(chunks.every(x=>x.length<=240));
 assert.equal(new DataView(audio.wav).getUint32(40,true),chunks.length*3*2,"all samples are included");
 self.onmessage({data:{type:"generate",id:4,text,voice:"test"}});
 await until(()=>metrics.active===1);
 self.onmessage({data:{type:"cancel",id:4}});
 self.onmessage({data:{type:"generate",id:5,text:"After cancel.",voice:"test"}});
 await until(()=>messages.some(m=>m.type==="audio"&&m.id===5));
 assert.ok(!messages.some(m=>m.id===4));
 assert.equal(metrics.peak,1);
});
