"use client";

import { useEffect, useState } from "react";
import { ChevronUp, Save } from "lucide-react";
import { AnimatedCollapse } from "@/components/ui/animated-collapse";
import { WebsiteSelect } from "@/components/ui/website-select";
import { InlineToggle } from "@/components/dashboard/form-elements";
import { SecurityField } from "@/components/dashboard/security-workspace";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type Threshold = {advanced:boolean;limit:number;window_seconds:number};
const WINDOWS = [10,30,60,120,180,300,600,1800,3600];

export function AntiNukeThreshold({action,busy,onSave}: {
  action:{key:string;label:string;threshold?:Threshold};
  busy:boolean;
  onSave:(value:Threshold)=>Promise<unknown>;
}) {
  const {language}=useLanguage();
  const en=language==="en";
  const saved=action.threshold;
  const [open,setOpen]=useState(false);
  const [advanced,setAdvanced]=useState(saved?.advanced ?? false);
  const [limit,setLimit]=useState(String(saved?.limit ?? 2));
  const [seconds,setSeconds]=useState(String(saved?.window_seconds ?? 30));
  const [preset,setPreset]=useState(String(saved?.window_seconds ?? 30));
  useEffect(()=>{
    setAdvanced(saved?.advanced ?? false);
    setLimit(String(saved?.limit ?? 2));
    const window=saved?.window_seconds ?? 30;
    setSeconds(String(window));setPreset(WINDOWS.includes(window)?String(window):"custom");
  },[saved?.advanced,saved?.limit,saved?.window_seconds]);
  const limitNumber=Number(limit),windowNumber=Number(seconds);
  const valid=/^\d+$/.test(limit)&&/^\d+$/.test(seconds)&&limitNumber<=100&&windowNumber>=1&&windowNumber<=3600;
  const dirty=saved ? advanced!==saved.advanced||limitNumber!==saved.limit||windowNumber!==saved.window_seconds : false;
  const duration=(value:number)=>value%60===0 ? `${value/60} ${en?"min":"Min."}` : `${value} ${en?"seconds":"Sekunden"}`;
  const id=`antinuke-threshold-${action.key}`;
  return <>
    <button type="button" className="cloudtix-security-rule-edit ct-collapse-trigger" aria-expanded={open} aria-controls={id}
      aria-label={`${action.label}: ${en?"advanced thresholds":"Erweiterte Schwellen"}`} onClick={()=>setOpen(value=>!value)}>
      <span>{en?"Advanced":"Erweitert"} · {saved?.advanced ? `${en?"More than":"Mehr als"} ${saved.limit} / ${duration(saved.window_seconds)}` : en?"Immediate protection":"Sofortschutz"}</span>
      <ChevronUp size={15} className={open?"rotate-180":""}/>
    </button>
    <AnimatedCollapse open={open} id={id}>
      <fieldset disabled={busy||!saved||!open} className="cloudtix-security-rule-fields">
        {!saved && <p role="status" className="text-sm text-slate-400">{en?"Update the main bot to configure thresholds.":"Aktualisiere den Hauptbot, um Schwellen einzustellen."}</p>}
        <InlineToggle checked={advanced} onCheckedChange={setAdvanced}
          label={en?"Use a custom threshold":"Eigene Schwelle verwenden"}
          ariaLabel={`${action.label}: ${en?"enable advanced mode":"Erweitert aktivieren"}`}/>
        <p className="text-sm leading-relaxed text-slate-400">{en?"Counts matching actions separately for each user and protection area. Save to apply changes.":"Zählt passende Aktionen getrennt je Nutzer und Schutzbereich. Änderungen mit Speichern übernehmen."}</p>
        {advanced && <>
          <SecurityField label={en?"Allowed actions":"Erlaubte Aktionen"} hint={en?"0–100. The next action triggers protection.":"0–100. Die nächste Aktion löst den Schutz aus."}>
            <input type="number" min={0} max={100} step={1} value={limit} onChange={event=>setLimit(event.target.value)}
              aria-label={`${action.label}: ${en?"allowed actions":"Erlaubte Aktionen"}`} className="cloudtix-security-input"/>
          </SecurityField>
          <SecurityField label={en?"Time window":"Zeitfenster"}>
            <WebsiteSelect value={preset} aria-label={`${action.label}: ${en?"time window":"Zeitfenster"}`}
              onChange={event=>{setPreset(event.target.value);if(event.target.value!=="custom")setSeconds(event.target.value);}}>
              {WINDOWS.map(value=><option key={value} value={String(value)}>{duration(value)}</option>)}
              <option value="custom">{en?"Custom duration":"Eigene Dauer"}</option>
            </WebsiteSelect>
          </SecurityField>
          {preset==="custom" && <SecurityField label={en?"Duration in seconds":"Dauer in Sekunden"} hint={en?"1–3600 seconds":"1–3600 Sekunden"}>
            <input type="number" min={1} max={3600} step={1} value={seconds} onChange={event=>setSeconds(event.target.value)}
              aria-label={`${action.label}: ${en?"duration in seconds":"Dauer in Sekunden"}`} className="cloudtix-security-input"/>
          </SecurityField>}
          {valid && <p className="text-sm leading-relaxed text-slate-300" role="status">{en
            ? `More than ${limitNumber} matching actions within ${duration(windowNumber)} triggers the existing protection.`
            : `Ab der ${limitNumber+1}. passenden Aktion innerhalb von ${duration(windowNumber)} greift die bestehende Schutzaktion.`}</p>}
          {action.key==="memup" && <p className="text-xs leading-relaxed text-slate-400">{en?"Counts dangerous role grants to other members. Unauthorized self-granted Administrator roles are still handled immediately.":"Gezählt werden gefährliche Rollenvergaben an andere Mitglieder. Eigenmächtige Administratorvergabe wird weiterhin sofort behandelt."}</p>}
        </>}
        {!advanced && <p className="text-sm text-slate-400">{en?"The existing protection applies immediately, without a custom counter.":"Der bisherige Schutz greift ohne eigene Zählschwelle."}</p>}
        <button type="button" disabled={busy||!saved||!dirty||!valid} className="cloudtix-workspace-action is-secondary disabled:opacity-40"
          onClick={()=>void onSave({advanced,limit:limitNumber,window_seconds:windowNumber})}>
          <Save size={14}/>{en?"Save threshold":"Schwelle speichern"}
        </button>
      </fieldset>
    </AnimatedCollapse>
  </>;
}
