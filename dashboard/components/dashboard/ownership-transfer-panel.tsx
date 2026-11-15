"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, Check, Loader2, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { UserPicker } from "@/components/dashboard/user-picker";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";

type Person = {id:string;name:string;avatar?:string|null};
type Ownership = {guild_id:string;guild_name:string;owner:Person;discord_owner:Person;version:number;dm_sent?:boolean|null};

export function OwnershipTransferPanel({guildId}: {guildId?:string}) {
  const {language} = useLanguage();
  const en = language === "en";
  const confirm = useDashboardConfirmation();
  const [servers,setServers] = useState<Array<{id:string;name:string}>>([]);
  const [chosen,setChosen] = useState(guildId || "");
  const [data,setData] = useState<Ownership|null>(null);
  const [target,setTarget] = useState("");
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    if (guildId) return;
    let active = true;
    api.listGuilds().then(rows=>{if(active)setServers(rows.map(row=>({id:String(row.id),name:row.name})));}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[guildId,revision]);
  useEffect(() => {
    if (!chosen) return;
    let active = true;
    setLoading(true);setData(null);setError("");setTarget("");
    api.getGuildOwnership(chosen).then(value=>{if(active)setData(value);})
      .catch(err=>{if(active)setError(err.message);}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[chosen,revision]);
  const transfer = useCallback(async () => {
    if (!data || data.guild_id!==chosen || busy || !/^\d{17,20}$/.test(target)) return;
    const allowed = await confirm({
      title:en ? "Transfer CloudTIX ownership?" : "CloudTIX-Zuständigkeit übertragen?",
      message:en ? `${target} will receive owner access to ${data.guild_name} in CloudTIX and its owner notifications. The user will receive a DM.` : `${target} erhält die Inhaberfreigaben für ${data.guild_name} in CloudTIX und dessen Inhaber-Benachrichtigungen. Der Nutzer erhält eine DM.`,
      confirmLabel:en ? "Transfer" : "Übertragen",
    });
    if (!allowed) return;
    setBusy(true);
    try {
      const result = await api.transferGuildOwnership(data.guild_id,target,data.version);
      setData(result);setTarget("");
      if (result.dm_sent===false) toast.warning(en ? "Ownership transferred. Discord could not deliver the DM." : "Zuständigkeit übertragen. Discord konnte die DM nicht zustellen.");
      else toast.success(en ? "CloudTIX ownership updated." : "CloudTIX-Zuständigkeit aktualisiert.");
    } catch(err:any) {
      toast.error(err?.message || (en?"Transfer failed.":"Übertragung fehlgeschlagen."));
      setRevision(v=>v+1);
    } finally { setBusy(false); }
  },[data,chosen,target,busy,confirm,en]);
  return <section className="cloudtix-settings-page max-w-4xl" data-no-translate>
    <header className="cloudtix-settings-heading"><DashboardHeadingContent><div>
      <p className="cloudtix-workspace-eyebrow">CLOUDTIX / OWNER</p>
      <h1>{en?"Transfer":"Übertragung"}</h1>
      <p>{en?"Choose who manages this server in CloudTIX and receives its owner notifications.":"Bestimme, wer diesen Server in CloudTIX verwaltet und seine Inhaber-Benachrichtigungen erhält."}</p>
    </div></DashboardHeadingContent></header>
    {!guildId && <label className="cloudtix-settings-card block"><span className="mb-2 block text-sm">Server</span>
      <select aria-label="Server" value={chosen} disabled={busy} onChange={e=>setChosen(e.target.value)} className="w-full rounded-xl border border-white/10 bg-transparent p-3">
        <option value="">{en?"Select a server":"Server auswählen"}</option>
        {servers.map(guild=><option key={guild.id} value={guild.id}>{guild.name}</option>)}
      </select></label>}
    {loading && <p role="status" className="flex items-center gap-2 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" />{en?"Loading ownership …":"Zuständigkeit wird geladen …"}</p>}
    {error && <div role="alert" className="cloudtix-settings-card"><p>{error}</p><button type="button" onClick={()=>setRevision(v=>v+1)} className="cloudtix-workspace-action is-secondary mt-3"><RefreshCw size={14}/>{en?"Retry":"Erneut laden"}</button></div>}
    {data && data.guild_id===chosen && <>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className="cloudtix-settings-card"><p className="mb-3 flex items-center gap-2 text-sm text-slate-400"><ShieldCheck size={16}/>{en?"Current CloudTIX owner":"Aktueller CloudTIX-Inhaber"}</p><h2>{data.owner.name}</h2><p className="mt-1 text-sm text-slate-400">{data.owner.id}</p></article>
        <article className="cloudtix-settings-card"><p className="mb-3 flex items-center gap-2 text-sm text-slate-400"><UserRound size={16}/>{en?"Discord server owner":"Discord-Serverinhaber"}</p><h2>{data.discord_owner.name}</h2><p className="mt-1 text-sm text-slate-400">{data.discord_owner.id}</p></article>
      </div>
      <div className="cloudtix-settings-card">
        <h2 className="mb-4">{en?"New CloudTIX owner":"Neuer CloudTIX-Inhaber"}</h2>
        <fieldset disabled={busy}><UserPicker guildId={chosen} value={target} onChange={setTarget} label={en?"Server member":"Servermitglied"} placeholder={en?"Search a member or paste an ID":"Mitglied suchen oder ID einfügen"}/></fieldset>
        <ul className="my-5 space-y-2 text-sm text-slate-400">
          {[en?"Owner access to this server’s dashboard":"Inhaberfreigaben für dieses Server-Dashboard",en?"Owner alerts, including Anti-Nuke notifications":"Inhaber-Benachrichtigungen einschließlich Anti-Nuke",en?"A DM confirming the assignment":"Bestätigung der Zuweisung per DM"].map(text=><li key={text} className="flex items-center gap-2"><Check size={14}/>{text}</li>)}
        </ul>
        <p className="mb-5 text-sm leading-relaxed text-slate-400">{en?"This changes CloudTIX ownership. Discord server ownership, global bot-owner privileges and Premium entitlements remain separate.":"Diese Übertragung gilt für CloudTIX. Der Discord-Serverbesitz, globale Bot-Owner-Rechte und Premium-Freigaben bleiben davon getrennt."}</p>
        <button type="button" onClick={()=>void transfer()} disabled={busy || !/^\d{17,20}$/.test(target) || target===data.owner.id} className="cloudtix-workspace-action disabled:opacity-40">{busy?<Loader2 size={16} className="animate-spin"/>:<ArrowRightLeft size={16}/>} {en?"Transfer ownership":"Zuständigkeit übertragen"}</button>
      </div>
    </>}
  </section>;
}
