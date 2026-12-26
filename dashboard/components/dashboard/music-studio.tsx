"use client";
import React, { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Clock, Disc3, FastForward, GripVertical, Heart, History, ListMusic, ListPlus, Mic, Music, Pause, Radio, Repeat, Rewind, RotateCcw, Shuffle, SkipBack, SkipForward, Sparkles, Square, ThumbsDown, Timer, UserRound, Volume1, Volume2, X, type LucideIcon } from "lucide-react";
import s from "./music-studio.module.css";

const keys: [string,string,string,LucideIcon][] = [
  ["pause","Pause","Pause",Pause],["skip","Überspringen","Skip",SkipForward],["stop","Stopp","Stop",Square],
  ["loop","Schleife","Loop",Repeat],["autoplay","Autoplay","Autoplay",Radio],["previous","Zurück","Previous",SkipBack],
  ["shuffle","Zufällig","Shuffle",Shuffle],["rewind","−10 s","−10 s",Rewind],["forward","+10 s","+10 s",FastForward],
  ["replay","Neustart","Restart",RotateCcw],["like","Like","Like",Heart],["dislike","Dislike","Dislike",ThumbsDown],
  ["save","Merken","Save",Bookmark],["saved","Merkliste","Saved",BookmarkCheck],["likes","Likes","Likes",Heart],
  ["profile","Musikprofil","Profile",UserRound],["suggest","Vorschläge","Suggest",Sparkles],["radio","KI-Autoplay","AI autoplay",Radio],
  ["louder","+5 %","+5 %",Volume2],["quieter","−5 %","−5 %",Volume1],["back30","−30 s","−30 s",Rewind],
  ["ahead30","+30 s","+30 s",FastForward],["queue","Warteschlange","Queue",ListMusic],["next","Danach","Next",SkipForward],
  ["remaining","Restzeit","Remaining",Timer],["artist","Künstler","Artist",Mic],["title","Titel","Title",Music],
  ["again","Einreihen","Enqueue",ListPlus],["history","Verlauf","History",History],["position","Position","Position",Clock],
];
const standard = keys.slice(0,10).map(([id])=>id);
type Config = {panel:string[]|null; progress:boolean; ai_music:boolean};
function time(ms:number){return Math.floor(ms/60000)+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")}

export function MusicStudio({settings,save,busy,en,track,position}:{
  settings:Config; save:(config:Config)=>Promise<void>; busy:boolean; en:boolean;
  track:{title?:string;author?:string;length?:number};position:number
}){
  const t=(de:string,eng:string)=>en?eng:de;
  const [panel,setPanel]=useState(settings.panel??standard);
  const [progress,setProgress]=useState(!!settings.progress);
  const [ai,setAi]=useState(!!settings.ai_music);
  const [selected,select]=useState("");
  const [hover,setHover]=useState("");
  const [ghost,setGhost]=useState<{id:string;x:number;y:number}|null>(null);
  const pointer=useRef<{id:string;x:number;y:number;moved:boolean}|null>(null);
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
  function finish(){pointer.current=null;setGhost(null);setHover("")}
  function tile(id:string){
    const Icon=lookup(id)[3], active=panel.includes(id);
    return <button type="button" key={id} data-studio-key={id} data-target={hover===id}
      aria-pressed={selected===id} disabled={busy||(!active&&panel.length>=25)}
      onClick={e=>{if(e.detail && pointer.current?.moved)return;active?select(selected===id?"":id):move(id,panel.length)}}>
      <span className={s.grip} aria-hidden onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointer.current={id,x:e.clientX,y:e.clientY,moved:false};
      }} onPointerMove={e=>{
        const p=pointer.current;
        if(!p||!e.isPrimary||(!p.moved&&Math.hypot(p.x-e.clientX,p.y-e.clientY)<5))return;
        p.moved=true;
        const el=document.elementFromPoint(e.clientX,e.clientY);
        setGhost({id,x:e.clientX,y:e.clientY});
        setHover(el?.closest<HTMLElement>("[data-studio-key]")?.dataset.studioKey||el?.closest<HTMLElement>("[data-zone]")?.dataset.zone||"");
        if(e.clientY<76||e.clientY>innerHeight-76){
          for(let node=e.currentTarget.parentElement;node;node=node.parentElement){
            if(node===document.scrollingElement||/(auto|scroll)/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight){
              node.scrollTop+=e.clientY<76?-22:22;break;
            }
          }
        }
      }} onPointerCancel={finish} onPointerUp={e=>{
        if(!pointer.current?.moved){finish();return}
        const el=document.elementFromPoint(e.clientX,e.clientY);
        const zone=el?.closest<HTMLElement>("[data-zone]")?.dataset.zone;
        const dest=el?.closest<HTMLElement>("[data-studio-key]")?.dataset.studioKey;
        if(zone==="shelf")move(id,-1);
        if(zone==="panel")move(id,dest?panel.indexOf(dest):panel.length);
        setGhost(null);setHover("");setTimeout(()=>{pointer.current=null},0);
      }}><GripVertical size={16}/></span><Icon size={15}/>{label(id)}
    </button>
  }
  const length=track.length||0;
  return <section className={s.studio}>
    <header><h2>{t("Panel anpassen","Customize panel")}</h2><span>{t("Kostenlos","Free")}</span></header>
    <p>{t("Ziehe Tasten am Griff oder tippe sie an. Pro Reihe passen fünf Tasten ins Discord-Panel.","Drag by the handle or tap a control. Each Discord row holds five buttons.")}</p>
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
        <button className={s.toggle} role="switch" aria-checked={progress} onClick={()=>setProgress(!progress)}>{t("Fortschrittsbalken","Progress bar")}<i/></button>
        <button className={s.toggle} role="switch" aria-checked={ai} onClick={()=>{
          if(!ai){const additions=["like","profile","suggest","radio"].filter(k=>!panel.includes(k));if(panel.length+additions.length<=25)setPanel([...panel,...additions])}
          setAi(!ai)
        }}>{t("KI-Musikprofil","AI music profile")}<i/></button>
        <p>{t("Mitglieder aktivieren ihr Profil selbst in Discord. Groq erhält dafür Titel und Künstler. KI-Autoplay startet nach der Warteschlange und endet mit der Sitzung.","Members opt in on Discord. Groq receives song and artist names. AI autoplay starts after the queue and ends with the session.")}</p>
        {ai&&(!panel.includes("radio")||!panel.includes("profile"))&&<p>{t("Füge Musikprofil und KI-Autoplay für die persönliche Steuerung hinzu.","Add Profile and AI autoplay for personal controls.")}</p>}
      </div>
      <aside data-zone="shelf" data-target={hover==="shelf"}><h3>{t("Nicht im Panel","Unused controls")} · {shelf.length}</h3>
        <div className={s.row}>{shelf.map(tile)}</div>
      </aside>
    </div>
    <footer><button disabled={busy} onClick={()=>{setPanel(standard);setProgress(false);setAi(false);select("")}}>{t("Standard","Reset")}</button>
      <button disabled={!dirty||busy} onClick={()=>save({panel,progress,ai_music:ai})}>{busy?t("Speichert …","Saving…"):t("Panel speichern","Save panel")}</button></footer>
    {ghost&&<div className={s.ghost} style={{left:ghost.x,top:ghost.y}}>{label(ghost.id)}</div>}
  </section>
}
