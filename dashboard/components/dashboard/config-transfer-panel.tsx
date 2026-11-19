"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, Download, FileJson, Loader2, Plus, RefreshCw, Sparkles, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { AnimatedCollapse } from "@/components/ui/animated-collapse";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./config-transfer.module.css";

type Group={id:string;label:string;rows:number;personal?:boolean;fields:Array<{key:string;label:string;required?:boolean}>};
type Selection=Record<string,string[]>;
type FileItem={id:string;label:string;created_at:number;code:string|null;bytes:number};
type Reference={id:string;name:string;kind:"channels"|"roles";type?:number|null;category?:string;contexts:string[];target_id:string|null;method:string};
type Plan={references:Reference[];targets:{channels:Array<{id:string;name:string;type:number;category?:string}>;roles:Array<{id:string;name:string}>};ai_state:string;notice:string};
type Flow="export-loading"|"export-select"|"export-code"|"export-ready"|"import-source"|"import-select"|"import-map"|"result"|"deleted"|null;
const all=(groups:Group[]):Selection=>Object.fromEntries(groups.map(group=>[group.id,group.fields.map(field=>field.key)]));

function TransferDialog({title,busy,loadingSettings,onClose,children,footer}:{title:string;busy:boolean;loadingSettings:boolean;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current,previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    document.body.style.overflow="hidden";if(dialog&&!dialog.open)dialog.showModal();
    return()=>{dialog?.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
  },[]);
  useEffect(()=>{ref.current?.querySelector<HTMLElement>("h2")?.focus();},[title]);
  return createPortal(<dialog ref={ref} className={styles.dialog} data-user-dashboard="true" aria-labelledby="transfer-dialog-title"
    onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <header><div><p>CLOUDTIX / KONFIGURATION</p><h2 id="transfer-dialog-title" tabIndex={-1}>{title}</h2></div><button type="button" aria-label="Dialog schließen" disabled={busy} onClick={onClose}><X size={19}/></button></header>
    <div className={styles.body}>{children}</div>
    {!loadingSettings&&<footer>{busy&&<span role="status"><Loader2 size={15} className="animate-spin"/> Wird verarbeitet …</span>}<div className={styles.actions}>{footer}</div></footer>}
  </dialog>,document.body);
}

function SettingsSelection({groups,value,onChange,disabled}:{groups:Group[];value:Selection;onChange:(value:Selection)=>void;disabled:boolean}) {
  const [expanded,setExpanded]=useState(false);
  return <div className={styles.groups}>
    <div className={styles.actions}><button type="button" disabled={disabled} onClick={()=>onChange(all(groups))}>Alle auswählen</button><button type="button" disabled={disabled} onClick={()=>onChange({})}>Alle abwählen</button></div>
    <button type="button" className={`${styles.expand} ct-collapse-trigger`} aria-expanded={expanded} aria-controls="transfer-setting-fields" onClick={()=>setExpanded(current=>!current)}><span>Erweitern · einzelne Einstellungen auswählen</span><ChevronDown size={16} className={expanded?"rotate-180":""}/></button>
    <div id="transfer-setting-fields" className={styles.groupList}>{groups.map(group=><article key={group.id} className={styles.group}>
      <label className={styles.switch}><span><strong>{group.label}</strong><small>{group.personal?"Mitgliederdaten · ":""}{group.fields.length} Einstellungen · {group.rows} Einträge</small></span><span>{value[group.id]?"Ja":"Nein"}</span><DashboardToggle aria-label={`${group.label} übernehmen`} checked={Boolean(value[group.id])} disabled={disabled} onChange={event=>{const next={...value};if(event.target.checked)next[group.id]=group.fields.map(field=>field.key);else delete next[group.id];onChange(next);}}/></label>
      <AnimatedCollapse open={expanded&&Boolean(value[group.id])} id={`transfer-fields-${group.id.replace(/[^a-zA-Z0-9]/g,"-")}`}>
        <fieldset disabled={disabled||!expanded} className={styles.fields}>{group.fields.map(field=><label key={field.key} className={styles.switch}><span>{field.label}{field.required&&<small>Für die Zuordnung erforderlich</small>}</span><DashboardToggle aria-label={`${group.label}: ${field.label}`} checked={value[group.id]?.includes(field.key)??false} disabled={field.required||disabled} onChange={event=>{const next={...value};const selected=event.target.checked?[...new Set([...(next[group.id]||[]),field.key])]:(next[group.id]||[]).filter(key=>key!==field.key);if(!selected.length||group.fields.some(item=>!item.required)&&selected.every(key=>group.fields.find(item=>item.key===key)?.required))delete next[group.id];else next[group.id]=selected;onChange(next);}}/></label>)}</fieldset>
      </AnimatedCollapse>
    </article>)}</div>
    {!groups.length&&<p className={styles.muted}>Noch keine übertragbaren Einstellungen vorhanden.</p>}
    <span className={styles.muted}>{Object.keys(value).length} Bereiche ausgewählt</span>
  </div>;
}

export function ConfigTransferPanel({guildId,guildName}:{guildId:string;guildName?:string}) {
  const {language}=useLanguage();
  const confirm=useDashboardConfirmation();
  const [flow,setFlow]=useState<Flow>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [files,setFiles]=useState<FileItem[]>([]);
  const [libraryError,setLibraryError]=useState("");
  const [groups,setGroups]=useState<Group[]>([]);
  const [selection,setSelection]=useState<Selection>({});
  const [users,setUsers]=useState(false);
  const [withCode,setWithCode]=useState(false);
  const [name,setName]=useState(guildName||"Server-Konfiguration");
  const [created,setCreated]=useState<FileItem|null>(null);
  const [code,setCode]=useState("");
  const [source,setSource]=useState<any>(null);
  const [autoAi,setAutoAi]=useState(false);
  const [plan,setPlan]=useState<Plan|null>(null);
  const [mapping,setMapping]=useState<Record<string,string>>({});
  const [result,setResult]=useState<any>(null);
  const [loadingLibrary,setLoadingLibrary]=useState(true);
  const catalogPreview=useRef<{guildId:string; promise:Promise<Group[]>; expires:number}|null>(null);
  const getExportGroups=useCallback((includeUsers=false)=>{
    if(includeUsers)return api.getTransferCatalog(guildId,true).then(data=>data.groups as Group[]);
    const cached=catalogPreview.current;
    if(cached?.guildId===guildId&&cached.expires>Date.now())return cached.promise;
    const promise=api.getTransferCatalog(guildId,false).then(data=>data.groups as Group[]);
    const entry={guildId,promise,expires:Infinity};
    catalogPreview.current=entry;
    void promise.then(()=>{entry.expires=Date.now()+20_000;},()=>{
      if(catalogPreview.current===entry)catalogPreview.current=null;
    });
    return promise;
  },[guildId]);
  const alive=useRef(true),acting=useRef(false),generation=useRef(0),requestId=useRef("");
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;};},[]);
  const refresh=useCallback(async()=>{setLoadingLibrary(true);try{const data=await api.getTransferLibrary(guildId);if(alive.current){setFiles(data.files);setLibraryError("");}}catch(err:any){if(alive.current)setLibraryError(err?.rawDetail==="Not Found"?"Für Export / Import bitte den Hauptbot mit dem aktuellen Startpaket neu starten.":err.message||"Dateien konnten nicht geladen werden.");}finally{if(alive.current)setLoadingLibrary(false);}},[guildId]);
  useEffect(()=>{void refresh(); void getExportGroups().catch(()=>{});},[refresh,getExportGroups]);
  const run=async(work:()=>Promise<any>,done:(value:any)=>void)=>{
    if(acting.current)return;acting.current=true;const id=++generation.current;setBusy(true);setError("");
    try{const value=await work();if(alive.current&&id===generation.current)done(value);}
    catch(err:any){if(alive.current&&id===generation.current){if(err?.status===410){setFlow("deleted");void refresh();}else setError(err?.rawDetail==="Not Found"?"Bitte den Hauptbot mit dem aktuellen Startpaket neu starten.":err?.message||"Die Aktion ist fehlgeschlagen.");}}
    finally{acting.current=false;if(alive.current&&id===generation.current)setBusy(false);}
  };
  const close=()=>{if(!acting.current){generation.current++;setFlow(null);setError("");}};
  const loadExport=()=>{
    setFlow("export-loading");
    void run(()=>getExportGroups(),(data:Group[])=>{
      setGroups(data);setSelection(all(data));setFlow("export-select");
    });
  };
  const startExport=()=>{
    setGroups([]);setSelection({});setUsers(false);setWithCode(false);setCreated(null);
    requestId.current=crypto.randomUUID();loadExport();
  };
  const startImport=()=>{setCode("");setSource(null);setPlan(null);setResult(null);setAutoAi(false);setError("");setFlow("import-source");};
  const download=async(item:FileItem)=>run(async()=>{
    const value=await api.getTransferFile(guildId,item.id);
    const blob=new Blob([JSON.stringify(value)],{type:"application/json"});const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");anchor.href=url;anchor.download=`cloudtix-${item.id.slice(0,12)}.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },()=>toast.success("Exportdatei heruntergeladen."));
  const onFile=async(file:File)=>{
    if(file.size>2*1024*1024+8192){setError("Die Datei ist zu groß. Maximal 2 MiB Konfiguration sind möglich.");return;}
    await run(async()=>{const source={file_text:await file.text()};return {resolved:await api.resolveTransfer(guildId,source),source};},value=>{setSource(value.source);setGroups(value.resolved.groups);setSelection(all(value.resolved.groups.filter((group:Group)=>!group.personal)));setFlow("import-select");});
  };
  const resolvedCount=plan?.references.filter(item=>mapping[item.id]).length||0;
  const ready=Boolean(plan)&&plan!.references.every(item=>mapping[item.id]);
  const titles:Record<Exclude<Flow,null>,string>={"export-loading":"Einstellungen werden geladen","export-select":"Export auswählen","export-code":"Datei & Import-Code","export-ready":"Export erstellt","import-source":"Datei oder Code importieren","import-select":"Einstellungen übernehmen","import-map":"Zuordnung prüfen","result":"Import abgeschlossen","deleted":"Datei gelöscht"};
  const back=(next:Flow)=>{setError("");setFlow(next);};
  const selected=Object.keys(selection).length>0;
  return <section className={styles.root}>
    <div className={styles.intro}><div><p className={styles.eyebrow}>KONFIGURATION</p><h2>Exportieren & importieren</h2><p>Übertrage die Einstellungen, die du brauchst. Andere Einstellungen bleiben beim Import erhalten.</p></div></div>
    <div className={styles.cards}>
      <article className={styles.card}><Download size={22}/><h3>Export erstellen</h3><p>Module und einzelne Einstellungen auswählen. Als Datei speichern und optional einen Import-Code erstellen.</p><button type="button" className={styles.primary} disabled={busy} onClick={startExport}><Plus size={16}/> Exportieren</button></article>
      <article className={styles.card}><Upload size={22}/><h3>Konfiguration importieren</h3><p>Datei hochladen oder Code eingeben. Auswahl und Kanalzuordnung vor dem Übernehmen prüfen.</p><button type="button" disabled={busy} onClick={startImport}><Upload size={16}/> Importieren</button></article>
    </div>
    <section className={styles.library}><header><div><h3>Deine Exportdateien</h3><p>Dateien und Codes dieses Servers verwalten.</p></div><button type="button" aria-label="Exportdateien neu laden" disabled={busy||loadingLibrary} onClick={()=>void refresh()}><RefreshCw size={16}/></button></header>
      {loadingLibrary&&<p role="status" className={styles.muted}>Dateien werden geladen …</p>}
      {libraryError&&<p role="alert" className={styles.error}>{libraryError}</p>}
      {!loadingLibrary&&!libraryError&&!files.length&&<div className={styles.empty}><FileJson size={26}/><p>Noch keine Exportdateien. Erstelle deinen ersten Export.</p></div>}
      {files.map(file=><article key={file.id} className={styles.file}><FileJson size={20}/><div><strong>{file.label}</strong><small>{new Date(file.created_at*1000).toLocaleString(language==="en"?"en-GB":"de-DE")} · {Math.max(1,Math.round(file.bytes/1024))} KB</small>{file.code?<div className={styles.code}><code>{file.code}</code><button type="button" aria-label={`Code für ${file.label} kopieren`} onClick={()=>void navigator.clipboard.writeText(file.code!).then(()=>toast.success("Code kopiert.")).catch(()=>toast.error("Code konnte nicht kopiert werden."))}><Copy size={14}/></button></div>:<small>Ohne Import-Code</small>}</div><div className={styles.actions}><button type="button" aria-label={`${file.label} herunterladen`} disabled={busy} onClick={()=>void download(file)}><Download size={16}/></button><button type="button" aria-label={`${file.label} löschen`} disabled={busy} onClick={async()=>{if(await confirm({title:"Exportdatei löschen?",message:"Datei und Code werden für zukünftige CloudTIX-Importe gesperrt. Bereits importierte Einstellungen bleiben erhalten.",confirmLabel:"Löschen"}))void run(()=>api.deleteTransfer(guildId,file.id),()=>{void refresh();toast.success("Exportdatei gelöscht.");});}}><Trash2 size={16}/></button></div></article>)}
      <p className={styles.muted}>Löschen sperrt die Datei und ihren Code im CloudTIX-Import. Bereits heruntergeladene Inhalte können nicht von fremden Geräten entfernt werden.</p>
      {error&&!flow&&<p role="alert" className={styles.error}>{error}</p>}
    </section>
    {flow&&<TransferDialog title={titles[flow]} busy={busy} loadingSettings={flow==="export-loading"&&busy} onClose={close} footer={<>
      {flow==="export-loading"&&!busy&&error&&<button type="button" className={styles.primary} onClick={loadExport}>Erneut versuchen</button>}
      {flow==="export-select"&&<button type="button" className={styles.primary} disabled={busy||!selected} onClick={()=>back("export-code")}>Weiter <ArrowRight size={15}/></button>}
      {flow==="export-code"&&<><button type="button" disabled={busy} onClick={()=>back("export-select")}><ArrowLeft size={15}/> Zurück</button><button type="button" className={styles.primary} disabled={busy||!selected} onClick={()=>void run(()=>api.createTransfer(guildId,{selection,include_user_data:users,with_code:withCode,label:name,request_id:requestId.current}),value=>{setCreated(value);setFlow("export-ready");void refresh();})}>Export erstellen <Check size={15}/></button></>}
      {flow==="export-ready"&&<><button type="button" disabled={busy} onClick={close}>Fertig</button><button type="button" className={styles.primary} disabled={busy||!created} onClick={()=>created&&void download(created)}><Download size={15}/> Datei herunterladen</button></>}
      {flow==="import-source"&&<button type="button" className={styles.primary} disabled={busy||!code.trim()} onClick={()=>void run(()=>api.resolveTransfer(guildId,{code:code.trim()}),value=>{setSource({code:code.trim()});setGroups(value.groups);setSelection(all(value.groups.filter((group:Group)=>!group.personal)));setFlow("import-select");})}>Code verwenden <ArrowRight size={15}/></button>}
      {flow==="import-select"&&<><button type="button" disabled={busy} onClick={()=>back("import-source")}><ArrowLeft size={15}/> Zurück</button><button type="button" className={styles.primary} disabled={busy||!selected} onClick={()=>void run(()=>api.planTransfer(guildId,{source,selection,auto_ai:autoAi}),value=>{setPlan(value);setMapping(Object.fromEntries(value.references.filter((item:Reference)=>item.target_id).map((item:Reference)=>[item.id,item.target_id])));setFlow("import-map");})}>Zuordnung prüfen <ArrowRight size={15}/></button></>}
      {flow==="import-map"&&<><button type="button" disabled={busy} onClick={()=>back("import-select")}><ArrowLeft size={15}/> Zurück</button><button type="button" className={styles.primary} disabled={busy||!ready} onClick={()=>void run(()=>api.applyTransfer(guildId,{source,selection,mapping}),value=>{setResult(value);setFlow("result");})}>Auswahl importieren <Check size={15}/></button></>}
      {(flow==="result"||flow==="deleted")&&<button type="button" className={styles.primary} onClick={close}>Verstanden</button>}
    </>}>
      {error&&<p role="alert" className={styles.error}>{error}</p>}
      {flow==="export-loading"&&busy&&<div className={styles.loader} role="status" aria-label="Einstellungen werden geladen"><Loader2 size={28} className="animate-spin" aria-hidden="true"/></div>}
      {flow==="export-select"&&<><p>Wähle mit Ja oder Nein, welche Bereiche in die Datei kommen. Unter „Erweitern“ wählst du einzelne Einstellungen.</p><label className={styles.switch}><span>Mitgliederdaten einschließen<small>Optional: XP, Warnungen und Ticketzähler. Zugangsdaten und globale Rechte werden nicht exportiert.</small></span><DashboardToggle aria-label="Mitgliederdaten einschließen" checked={users} disabled={busy} onChange={event=>{const checked=event.target.checked;void run(()=>getExportGroups(checked),(value:Group[])=>{setUsers(checked);setGroups(value);setSelection(all(value));});}}/></label><SettingsSelection groups={groups} value={selection} onChange={setSelection} disabled={busy}/></>}
      {flow==="export-code"&&<><label className={styles.field}>Bezeichnung<input maxLength={100} value={name} onChange={event=>setName(event.target.value)} disabled={busy}/></label><label className={styles.switch}><span>Import-Code erstellen<small>Mit dem Code können die ausgewählten Einstellungen auf einem anderen Server importiert werden.</small></span><span>{withCode?"Ja":"Nein"}</span><DashboardToggle aria-label="Import-Code erstellen" checked={withCode} disabled={busy} onChange={event=>setWithCode(event.target.checked)}/></label><p className={styles.muted}>Die Datei wird in deiner Liste gespeichert. Nur die ausgewählten Einstellungen werden aufgenommen.</p></>}
      {flow==="export-ready"&&created&&<><p><Check size={18} className={styles.inline}/> Der Export wurde erstellt und deiner Dateiliste hinzugefügt.</p>{created.code&&<div className={styles.code}><code>{created.code}</code><button type="button" onClick={()=>void navigator.clipboard.writeText(created.code!).then(()=>toast.success("Code kopiert.")).catch(()=>toast.error("Code konnte nicht kopiert werden."))}><Copy size={15}/> Kopieren</button></div>}<p className={styles.muted}>Lade die Datei herunter oder verwende den optionalen Code.</p></>}
      {flow==="import-source"&&<><label className={styles.upload}><FileJson size={25}/><span>Exportdatei auswählen</span><small>CloudTIX-JSON-Datei, auch bisherige Konfigurationsexporte</small><input type="file" accept=".json,application/json" aria-label="Exportdatei auswählen" disabled={busy} onChange={event=>{const file=event.target.files?.[0];if(file)void onFile(file);event.target.value="";}}/></label><div className={styles.separator}>oder</div><label className={styles.field}>Import-Code<input placeholder="CT-…" value={code} onChange={event=>setCode(event.target.value)} disabled={busy} autoComplete="off" spellCheck={false}/></label></>}
      {flow==="import-select"&&<><p>Wähle nur die Einstellungen, die du übernehmen möchtest. Andere Werte bleiben erhalten.</p><SettingsSelection groups={groups} value={selection} onChange={setSelection} disabled={busy}/><label className={styles.switch}><span><Sparkles size={16} className={styles.inline}/> Auto AI Fix<small>Sucht passende vorhandene Kanäle für die importierten Module. Die KI erhält Kanalstruktur und Modulbezug, keine Nachrichteninhalte.</small></span><DashboardToggle aria-label="Auto AI Fix" checked={autoAi} disabled={busy} onChange={event=>setAutoAi(event.target.checked)}/></label></>}
      {flow==="import-map"&&plan&&<><p>{resolvedCount} von {plan.references.length} Zuordnungen vorbereitet. Prüfe die Vorschläge vor dem Import.</p>{plan.notice&&<p role="status" className={styles.error}>{plan.notice}</p>}{plan.ai_state==="used"&&<p className={styles.muted}>KI-Vorschläge sind vorbereitet. Du kannst jede Zuordnung ändern.</p>}{!plan.references.length&&<p className={styles.muted}>Diese Auswahl enthält keine Kanal- oder Rollenverweise.</p>}{plan.references.map(item=><div key={item.id} className={styles.mapping}><div><strong>{item.kind==="roles"?"Rolle":"Kanal"}: {item.name}</strong><small>{item.contexts.slice(0,2).join(" · ")}</small><small>{item.method==="ai"?"KI-Vorschlag":item.target_id?"Passender Eintrag gefunden":"Auswahl erforderlich"}</small></div><WebsiteSelect aria-label={`Zuordnung für ${item.name}`} value={mapping[item.id]||""} disabled={busy} searchable onChange={event=>setMapping(current=>({...current,[item.id]:event.target.value}))}><option value="">Passenden Eintrag wählen</option>{plan.targets[item.kind].filter(target=>item.kind==="roles"||item.type==null||("type" in target&&(target.type===item.type||[0,5].includes(item.type)&&[0,5].includes(Number(target.type))))).map(target=><option key={target.id} value={target.id}>{"category" in target&&target.category?`${target.category} / `:""}{target.name} · {target.id.slice(-5)}</option>)}</WebsiteSelect></div>)}<p className={styles.muted}>Es werden keine Discord-Kanäle erstellt oder gelöscht. Nur ausgewählte Konfigurationswerte werden übernommen.</p></>}
      {flow==="result"&&result&&<><p><Check size={18} className={styles.inline}/> {result.rows_written} Einträge in {result.databases_written} Datenbanken übernommen.</p>{result.errors?.length>0&&<div role="alert" className={styles.error}><strong>Nicht alles konnte übernommen werden.</strong>{result.errors.map((message:string)=><p key={message}>{message}</p>)}</div>}<p>Deine übrigen Einstellungen bleiben erhalten.</p></>}
      {flow==="deleted"&&<p>Diese Datei wurde gelöscht. Der zugehörige Code und der Import sind gesperrt. Bitte eine neue Exportdatei verwenden.</p>}
    </TransferDialog>}
  </section>;
}
