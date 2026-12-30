/** Small, sentence-friendly chunks avoid silently truncating long paragraphs
 * at the speech model's token limit. No words are omitted. */
export function splitTtsText(text:string,maxChars=240):string[]{
  const normalized=text.trim().replace(/\s+/g," ");
  if(!normalized)return [];
  const result:string[]=[];
  let remaining=normalized;
  while(remaining.length>maxChars){
    const prefix=remaining.slice(0,maxChars+1);
    const punctuation=[...prefix.matchAll(/[.!?;:]\s/g)].at(-1)?.index;
    const space=prefix.lastIndexOf(" ");
    const boundary=punctuation!==undefined&&punctuation>maxChars*0.45?punctuation+1:space>0?space:maxChars;
    result.push(remaining.slice(0,boundary).trim());
    remaining=remaining.slice(boundary).trimStart();
  }
  if(remaining)result.push(remaining);
  return result;
}
export function pcm16Wav(chunks:readonly Float32Array[],sampleRate:number):ArrayBuffer{
  const samples=chunks.reduce((count,chunk)=>count+chunk.length,0);
  const wav=new ArrayBuffer(44+samples*2);
  const view=new DataView(wav);
  const str=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  str(0,"RIFF");view.setUint32(4,36+samples*2,true);str(8,"WAVE");
  str(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);
  view.setUint16(22,1,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,"data");view.setUint32(40,samples*2,true);
  let offset=44;
  for(const chunk of chunks)for(const sample of chunk){
    const value=Math.max(-1,Math.min(1,sample));
    view.setInt16(offset,Math.round(value<0?value*32768:value*32767),true);offset+=2;
  }
  return wav;
}
