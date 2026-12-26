"use client";
import { createPortal } from "react-dom";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Disc3, GripVertical, RotateCcw, X } from "lucide-react";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import tiles from "./music-tiles.png";
import tileNames from "./music-tiles.json";
import s from "./music-studio.module.css";

const keys: [string,string,string][] = [
  ["pause","Pause","Pause"],["skip","Überspringen","Skip"],["stop","Stopp","Stop"],
  ["loop","Schleife","Loop"],["autoplay","Autoplay","Autoplay"],["previous","Zurück","Previous"],
  ["shuffle","Zufällig","Shuffle"],["rewind","−10 s","−10 s"],["forward","+10 s","+10 s"],
  ["replay","Neustart","Restart"],["like","Like","Like"],["dislike","Dislike","Dislike"],
  ["save","Merken","Save"],["saved","Merkliste","Saved"],["likes","Likes","Likes"],
  ["profile","Musikprofil","Profile"],["suggest","Vorschläge","Suggest"],["radio","KI-Autoplay","AI autoplay"],
  ["louder","+5 %","+5 %"],["quieter","−5 %","−5 %"],["back30","−30 s","−30 s"],
  ["ahead30","+30 s","+30 s"],["queue","Warteschlange","Queue"],["next","Danach","Next"],
  ["remaining","Restzeit","Remaining"],["artist","Künstler","Artist"],["title","Titel","Title"],
  ["again","Einreihen","Enqueue"],["history","Verlauf","History"],["position","Position","Position"],
];
function Tile({id}:{id:string}){
  return <i aria-hidden className={s.tile} style={{
    backgroundImage:"url("+tiles.src+")",
    backgroundPosition:"center "+(100*tileNames.indexOf(id)/(tileNames.length-1))+"%"
  }}/>;
}

const standard = keys.slice(0,10).map(([id])=>id);
type Config = {panel:string[]|null; progress:boolean; ai_music:boolean};
function time(ms:number){return Math.floor(ms/60000)+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")}

export function MusicStudio({settings,save,busy,en,track,position}:{
  settings:Config; save:(config:Config)=>Promise<boolean>; busy:boolean; en:boolean;
  track:{title?:string;author?:string;length?:number};position:number
}){
  const t=(de:string,eng:string)=>en?eng:de;
  const confirmReset=useDashboardConfirmation();
  const [panel,setPanel]=useState(settings.panel??standard);
  const [progress,setProgress]=useState(!!settings.progress);
  const [ai,setAi]=useState(!!settings.ai_music);
  const [selected,select]=useState("");
  const [hover,setHover]=useState("");
  const [ghost,setGhost]=useState<{id:string;x:number;y:number}|null>(null);
  const pointer = useRef<{
    id:string; pointerId:number; x:number; y:number; lifted:boolean; handle:boolean;
    timer:number; frame:number; source:HTMLButtonElement;
  } | null>(null);
  const added = useRef<string[]>([]);
  const shelf=keys.map(([id])=>id).filter(id=>!panel.includes(id));
  const index=panel.indexOf(selected);
  const dirty=panel.join()!==(settings.panel??standard).join()||progress!==!!settings.progress||ai!==!!settings.ai_music;
  const lookup=(id:string)=>keys.find(k=>k[0]===id)!;
  const label=(id:string)=>lookup(id)[en?2:1];
  function move(id:string,at:number){
    const next=panel.filter(k=>k!==id);
    if(at>=0)next.splice(at,0,id);
    if(next.length<1||next.length>25)return;
    setPanel(next);select(at<0?"":id);
  }

  function finish(){
    const drag=pointer.current;
    pointer.current=null;
    if(drag){
      clearTimeout(drag.timer);
      cancelAnimationFrame(drag.frame);
      if(drag.source.hasPointerCapture(drag.pointerId))drag.source.releasePointerCapture(drag.pointerId);
    }
    setGhost(null);setHover("");
  }

  useEffect(()=>{
    // Leave normal scrolling alone until a long press actually lifts a tile.
    function touch(e:TouchEvent){
      if(e.touches.length>1){finish();return}
      if(pointer.current?.lifted && e.cancelable)e.preventDefault();
    }
    function escape(e:KeyboardEvent){if(e.key==="Escape")finish()}
    document.addEventListener("touchmove",touch,{passive:false});
    window.addEventListener("blur",finish);
    window.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("touchmove",touch);
      window.removeEventListener("blur",finish);
      window.removeEventListener("keydown",escape);
      finish();
    };
  },[]);

  function target(x:number,y:number){
    const el=document.elementFromPoint(x,y);
    const zone=el?.closest<HTMLElement>("[data-zone]")?.dataset.zone;
    return {zone,key:el?.closest<HTMLElement>("[data-studio-key]")?.dataset.studioKey};
  }

  function follow(){
    const drag=pointer.current;
    if(!drag?.lifted)return;
    const {id,x,y,source}=drag;
    for(let node=source.parentElement;node;node=node.parentElement){
      const root=node===document.scrollingElement;
      if(!root&&(!/(auto|scroll)/.test(getComputedStyle(node).overflowY)||node.scrollHeight<=node.clientHeight))continue;
      const rect=node.getBoundingClientRect();
      const top=root?0:Math.max(0,rect.top), bottom=root?innerHeight:Math.min(innerHeight,rect.bottom);
      const delta=y<top+80?y-top-80:y>bottom-80?y-bottom+80:0;
      if(delta)node.scrollTop+=Math.max(-15,Math.min(15,delta/5));
      break;
    }
    const hit=target(x,y);
    setHover(hit.key||hit.zone||"");
    setGhost(prev=>prev?.x===x&&prev.y===y?prev:{id,x,y});
    drag.frame=requestAnimationFrame(follow);
  }

  function lift(){
    const drag=pointer.current;
    if(!drag||drag.lifted)return;
    clearTimeout(drag.timer);
    drag.lifted=true;
    follow();
  }

  function tile(id:string){
    const active=panel.includes(id);
    return <button type="button" key={id} data-studio-key={id} data-target={hover===id}
      data-lifted={ghost?.id===id} aria-pressed={selected===id} disabled={busy||(!active&&(panel.length>=25||(!ai&&["radio","suggest"].includes(id))))}
      onContextMenu={e=>e.preventDefault()}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0||pointer.current)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointer.current={id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,source:e.currentTarget,
          lifted:false,handle:!!(e.target as Element).closest("span"),timer:window.setTimeout(lift,e.pointerType==="mouse"?160:260),frame:0};
      }}
      onPointerMove={e=>{
        const drag=pointer.current;
        if(!drag||drag.pointerId!==e.pointerId)return;
        if(!drag.lifted){
          if(Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<8)return;
          if(e.pointerType==="touch"&&!drag.handle){finish();return}
          lift();
        }
        drag.x=e.clientX;drag.y=e.clientY;
      }}
      onPointerCancel={finish}
      onLostPointerCapture={()=>{if(pointer.current?.id===id)finish()}}
      onPointerUp={e=>{
        const drag=pointer.current;
        if(!drag||drag.pointerId!==e.pointerId)return;
        if(drag.lifted){
          // A synthetic click may land on the newly exposed control after drop.
          const swallow=(click:MouseEvent)=>{
            if(click.detail){click.preventDefault();click.stopImmediatePropagation()}
          };
          document.addEventListener("click",swallow,{capture:true,once:true});
          const release=()=>document.removeEventListener("click",swallow,true);
          document.addEventListener("pointerdown",release,{once:true,capture:true});
          setTimeout(()=>{release();document.removeEventListener("pointerdown",release,true)},350);
          const {zone,key}=target(e.clientX,e.clientY);
          if(zone==="shelf"&&active)move(id,-1);
          if(zone==="panel"&&key!==id)move(id,key?panel.indexOf(key):panel.length);
          const studio=drag.source.closest("section");
          if(zone && matchMedia("(prefers-reduced-motion:no-preference)").matches){
            requestAnimationFrame(()=>{
              const tile=studio?.querySelector<HTMLElement>('[data-studio-key="'+id+'"]');
              tile?.animate([{scale:1.06,opacity:.75},{scale:.98,opacity:1,offset:.7},{scale:1}],
                {duration:230,easing:"cubic-bezier(.2,.8,.2,1)"});
            });
          }
        }
        finish();
      }}
      onClick={()=>active?select(selected===id?"":id):move(id,panel.length)}>
      <span className={s.grip} aria-hidden><GripVertical size={16}/></span><Tile id={id}/>{label(id)}
    </button>
  }
  const isDefault = !progress && !ai && panel.join()===standard.join();
  async function reset(){
    if (busy || (isDefault && !dirty)) return;
    const confirmed=await confirmReset({
      title:t("Panel auf Standard zurücksetzen?","Reset panel to standard?"),
      message:t("Die zehn ursprünglichen Tasten werden gespeichert. Fortschrittsbalken und KI-Musikprofil werden ausgeschaltet. Deine Playlists, Likes und gespeicherten Titel bleiben erhalten.",
        "This saves the original ten buttons and turns off the progress bar and AI music profiles. Playlists, likes and saved tracks stay intact."),
      confirmLabel:t("Zurücksetzen","Reset")
    });
    if(!confirmed || !await save({panel:standard,progress:false,ai_music:false}))return;
    added.current=[];
    setPanel(standard);
    setProgress(false);
    setAi(false);
    select("");
  }
  const length=track.length||0;
  return <section className={s.studio}>
    <header><h2>{t("Panel anpassen","Customize panel")}</h2><span>{t("Kostenlos","Free")}</span></header>
    <p>{t("Halte eine Taste gedrückt und ziehe sie an ihren Platz. Antippen geht auch. Pro Reihe passen fünf Tasten ins Discord-Panel.","Hold and drag any button, or tap to edit. Each Discord row holds five buttons.")}</p>
    <div className={s.columns}>
      <div>
        <div className={s.preview} data-zone="panel" data-target={hover==="panel"}>
          <small>Discord · {t("Vorschau","Preview")}</small>
          <div className={s.song}><Disc3 size={42}/><div><strong>{track.title||t("Aktueller Titel","Current track")}</strong><p>{track.author||t("Künstler","Artist")}</p></div></div>
          {progress&&<div className={s.timeline}><span>{time(position)}</span><i><b style={{width:(length?Math.min(100,position/length*100):0)+"%"}}/></i>{length?time(length):"–:––"}</div>}
          {panel.filter((_,i)=>i%5===0).map((_,i)=><div className={s.row} key={i}>{panel.slice(i*5,i*5+5).map(tile)}</div>)}
        </div>
        <div className={s.tools} aria-live="polite">
          <span>{index<0?panel.length+" / 25":label(selected)}</span>
          {index>=0&&<>
            <button disabled={!index} aria-label={t("Nach links","Move left")} onClick={()=>move(selected,index-1)}><ArrowLeft size={17}/></button>
            <button disabled={index===panel.length-1} aria-label={t("Nach rechts","Move right")} onClick={()=>move(selected,index+1)}><ArrowRight size={17}/></button>
            <button disabled={panel.length===1} aria-label={t("Entfernen","Remove")} onClick={()=>move(selected,-1)}><X size={17}/></button>
          </>}
        </div>
        <label className={s.toggle}>
          {t("Fortschrittsbalken","Progress bar")}
          <DashboardToggle disabled={busy} checked={progress} onChange={e=>setProgress(e.target.checked)}/>
        </label>
        <label className={s.toggle}>
          {t("KI-Musikprofil","AI music profile")}
          <DashboardToggle disabled={busy} checked={ai} onChange={e=>{
            const enabled=e.target.checked;
            if(enabled){
              const additions=["like","profile","suggest","radio"].filter(k=>!panel.includes(k));
              added.current=panel.length+additions.length<=25?additions:[];
              setPanel([...panel,...added.current]);
            }else{
              const remaining=panel.filter(k=>!added.current.includes(k)&&k!=="suggest"&&k!=="radio");
              setPanel(remaining.length?remaining:standard);
              added.current=[];
            }
            select("");
            setAi(enabled);
          }}/>
        </label>
        <p>{t("Mitglieder aktivieren ihr Profil selbst in Discord. Groq erhält dafür Titel und Künstler. KI-Autoplay startet nach der Warteschlange und endet mit der Sitzung.","Members opt in on Discord. Groq receives song and artist names. AI autoplay starts after the queue and ends with the session.")}</p>
        {ai&&(!panel.includes("radio")||!panel.includes("profile"))&&<p>{t("Füge Musikprofil und KI-Autoplay für die persönliche Steuerung hinzu.","Add Profile and AI autoplay for personal controls.")}</p>}
      </div>
      <aside data-zone="shelf" data-target={hover==="shelf"}><h3>{t("Nicht im Panel","Unused controls")} · {shelf.length}</h3>
        {!ai&&<p>{t("Für Vorschläge und KI-Autoplay aktiviere das KI-Musikprofil.","Enable AI music profiles to add suggestions and AI autoplay.")}</p>}
        <div className={s.row}>{shelf.map(tile)}</div>
      </aside>
    </div>
    <footer>
      <button type="button" disabled={busy||(isDefault&&!dirty)} onClick={reset}>
        <RotateCcw aria-hidden size={16}/>{t("Auf Standard zurücksetzen","Reset to Standard")}
      </button>
      <button disabled={!dirty||busy} onClick={()=>save({panel,progress,ai_music:ai})}>{busy?t("Speichert …","Saving…"):t("Panel speichern","Save panel")}</button></footer>
    {ghost&&createPortal(<div aria-hidden className={s.ghost} style={{left:ghost.x,top:ghost.y}}>
      <GripVertical size={16}/><Tile id={ghost.id}/>{label(ghost.id)}
    </div>,document.body)}
  </section>
}
