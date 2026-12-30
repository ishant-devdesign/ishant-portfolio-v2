"use client";

import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {usePathname} from "next/navigation";
import {useArticleReader,type ArticleReader} from "@/hooks/use-article-reader";
import {KOKORO_VOICES} from "@/lib/reader/kokoro";
import {clearReaderHighlights} from "@/lib/reader/highlight";

export type ListenSource={href:string;title:string};
type StartSource=ListenSource & {container?:HTMLElement};
type ReaderContextValue={
  reader:ArticleReader;
  source:ListenSource|null;
  loading:boolean;
  error:string|null;
  start:(source:StartSource,voice:string)=>void;
  stop:()=>void;
  register:(href:string,container:HTMLElement)=>()=>void;
};
const ReaderContext=createContext<ReaderContextValue|null>(null);
type ListenContextValue=Pick<ReaderContextValue,"source"|"loading"|"start"> & {browserVoices:SpeechSynthesisVoice[];sessionActive:boolean;playing:boolean;toggle:()=>void};
const ListenContext=createContext<ListenContextValue|null>(null);

export function useSiteReader(){
  const context=useContext(ReaderContext);
  if(!context)throw new Error("ReaderProvider is missing");
  return context;
}
export function useListenMenu(){return useContext(ListenContext);}

export function isPublicListenHref(href:string){
  return /^\/(blogs|projects)\/[a-zA-Z0-9_-]+$/.test(href)&&!href.endsWith("/new");
}

/** Parse inert HTML, never attach or execute remote markup. Only a matching
 * published detail main may be read; all other tags remain detached. */
export function readPublicArticleHtml(html:string,href:string):HTMLElement|null{
  if(!isPublicListenHref(href))return null;
  const template=document.createElement("template");
  template.innerHTML=html;
  const main=Array.from(template.content.querySelectorAll<HTMLElement>("main[data-detail-ready]"))
    .find(node=>node.dataset.detailReady===href)??null;
  main?.remove();
  return main;
}

export function ReaderProvider({children}:{children:ReactNode}){
  const pathname=usePathname();
  const containerRef=useRef<HTMLElement|null>(null);
  const reader=useArticleReader({containerRef});
  const readerRef=useRef(reader);
  const [source,setSource]=useState<ListenSource|null>(null);
  const sourceRef=useRef<ListenSource|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const requestRef=useRef<AbortController|null>(null);
  const mountedArticles=useRef(new Map<string,HTMLElement>());

  useLayoutEffect(()=>{readerRef.current=reader;},[reader]);
  const register=useCallback((href:string,container:HTMLElement)=>{
    mountedArticles.current.set(href,container);
    if(sourceRef.current?.href===href&&readerRef.current.sessionActive)readerRef.current.rebind(container);
    return ()=>{
      if(mountedArticles.current.get(href)===container)mountedArticles.current.delete(href);
      if(sourceRef.current?.href===href)clearReaderHighlights();
    };
  },[]);
  useEffect(()=>()=>requestRef.current?.abort(),[]);
  useEffect(()=>{
    if(pathname!==source?.href)clearReaderHighlights();
    else{
      const mounted=mountedArticles.current.get(pathname);
      if(mounted&&readerRef.current.sessionActive)readerRef.current.rebind(mounted);
    }
  },[pathname,source?.href]);

  const stop=useCallback(()=>{
    requestRef.current?.abort();requestRef.current=null;
    readerRef.current.stop();
    sourceRef.current=null;setSource(null);setLoading(false);setError(null);
  },[]);
  const start=useCallback((next:StartSource,voice:string)=>{
    if(!isPublicListenHref(next.href))return;
    if(KOKORO_VOICES.some(item=>item.id===voice))void readerRef.current.primeAudio();
    requestRef.current?.abort();
    readerRef.current.stop();
    const request=new AbortController();
    requestRef.current=request;
    const nextSource={href:next.href,title:next.title};
    sourceRef.current=nextSource;setSource(nextSource);setError(null);setLoading(true);
    const begin=(container:HTMLElement)=>{
      if(request.signal.aborted||requestRef.current!==request)return;
      requestRef.current=null;
      readerRef.current.startFrom(container,voice);
      setLoading(false);
    };
    const local=next.container??mountedArticles.current.get(next.href);
    if(local?.isConnected){begin(local);return;}
    void (async()=>{
      try{
        const response=await fetch(next.href,{credentials:"omit",redirect:"error",headers:{Accept:"text/html"},signal:request.signal});
        if(!response.ok)throw new Error("Article unavailable");
        const container=readPublicArticleHtml(await response.text(),next.href);
        if(!container)throw new Error("Article unavailable");
        const live=mountedArticles.current.get(next.href);
        begin(live?.isConnected?live:container);
      }catch{
        if(request.signal.aborted||requestRef.current!==request)return;
        requestRef.current=null;setLoading(false);
        setError("Could not load this article. Please try again.");
      }
    })();
  },[]);
  const toggle=useCallback(()=>readerRef.current.toggle(),[]);
  // Card menus do not subscribe to current passage/word/progress updates.
  const listenMenu=useMemo(()=>({source,loading,start,browserVoices:reader.browserVoices,sessionActive:reader.sessionActive,playing:reader.playing,toggle}),[source,loading,start,reader.browserVoices,reader.sessionActive,reader.playing,toggle]);
  return <ReaderContext.Provider value={{reader,source,loading,error,start,stop,register}}><ListenContext.Provider value={listenMenu}>{children}</ListenContext.Provider></ReaderContext.Provider>;
}
