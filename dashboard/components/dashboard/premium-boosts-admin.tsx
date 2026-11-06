"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { boostMessage } from "@/lib/premium-boost-copy";
import { toast } from "sonner";

export function PremiumBoostsAdmin() {
  const de=useWebsiteLocale().startsWith("de"), t=(a:string,b:string)=>de?a:b;
  const [rows,setRows]=useState<any[]>([]),[busy,setBusy]=useState(""),[error,setError]=useState("");
  const [launch,setLaunch]=useState<any>({enabled:false}),[canActivate,setCanActivate]=useState(false),[release,setRelease]=useState({monetization:false,terms_reviewed:false});
  const [draft,setDraft]=useState<Record<string,{since?:string;verified?:boolean;note?:string}>>({});
  const load=useCallback(async()=>{try{const data=await api.adminBoostPremium();setRows(data.orders);setLaunch(data.launch);setCanActivate(data.can_activate);setError("");}catch(e:any){setError(e.message);}},[]);
  useEffect(()=>{void load();},[load]);
  const save=async(id:string,action:string)=>{setBusy(id);try{const form=draft[id]||{};await api.decideBoostPremium(id,{action,verified:!!form.verified,note:form.note||"",both_since:form.since?Math.floor(new Date(form.since).getTime()/1000):null});await load();toast.success(t("Boost-Prüfung gespeichert.","Boost verification saved."));}catch(e:any){toast.error(boostMessage(e.message,de));}finally{setBusy("");}};
  const review=rows.filter(row=>["awaiting_manual","manual_review","verification_gap"].includes(row.status)||(row.boosts===2&&row.status==="active"));
  return <section data-no-translate data-premium-boosts-admin className="space-y-4 rounded-2xl border border-white/10 p-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">{t("Boost-Prüfungen","Boost verification")}</h3><p className="mt-2 text-sm text-neutral-400">{t("Zwei Boosts müssen anhand der Discord-Boostliste manuell zugeordnet und bis Tag 28 geprüft werden. Die Bot-API meldet nur den Booster-Status.","Verify both boosts in Discord manually and keep checking through day 28. The bot API only reports booster status.")}</p></div><button onClick={()=>void load()} className="rounded-lg border border-white/15 px-3 py-2">{t("Aktualisieren","Refresh")}</button></header>
    <div className="space-y-3 rounded-xl border border-white/15 p-4"><strong>{launch.enabled?t("Boost-Einlösung aktiv","Boost redemption enabled"):t("Boost-Einlösung noch gesperrt","Boost redemption not enabled")}</strong>
      {canActivate&&<><label className="flex gap-2 text-sm"><DashboardToggle checked={release.monetization} onChange={e=>setRelease(old=>({...old,monetization:e.target.checked}))}/>{t("Discord-Monetarisierung eingerichtet und Zulässigkeit des Boost-Modells geklärt.","Discord monetization is configured and the boost model has been cleared.")}</label>
      <label className="flex gap-2 text-sm"><DashboardToggle checked={release.terms_reviewed} onChange={e=>setRelease(old=>({...old,terms_reviewed:e.target.checked}))}/>{t("Angebot, Betreiberangaben und rechtliche Bedingungen geprüft.","Offer, operator details and legal terms reviewed.")}</label>
      <button disabled={!!busy||(!launch.enabled&&(!release.monetization||!release.terms_reviewed))} onClick={async()=>{setBusy("settings");try{await api.configureBoostPremium({enabled:!launch.enabled,...release});await load();}catch(e:any){toast.error(boostMessage(e.message,de));}finally{setBusy("");}}} className="rounded-lg border border-white/25 px-3 py-2 disabled:opacity-40">{launch.enabled?t("Neue Einlösungen sperren","Disable new redemptions"):t("Boost-Einlösung freigeben","Enable boost redemption")}</button></>}
    </div>
    {error&&<p role="alert" className="text-amber-200">{boostMessage(error,de)}</p>}
    {!error&&!review.length&&<p className="text-sm text-neutral-400">{t("Keine offenen Boost-Prüfungen.","No outstanding boost verifications.")}</p>}
    {review.map(row=>{const form=draft[row.id]||{}, update=(patch:any)=>setDraft(old=>({...old,[row.id]:{...old[row.id],...patch}}));return <article key={row.id} className="space-y-3 rounded-xl border border-white/10 p-4">
      <p className="font-bold">Discord {row.user_id} · {row.boosts} Boost(s) · {row.months} {t("Monate","months")}</p>
      <p className="text-sm text-neutral-400">{row.status==="awaiting_manual"?t("Erste Bestätigung erforderlich","Initial confirmation required"):row.status==="active"?t("Haltefrist läuft – beide Boosts regelmäßig kontrollieren","Holding period running — check both boosts regularly"):row.status==="manual_review"?t("28-Tage-Abschlussprüfung fällig","28-day final check due"):t("Überwachungslücke prüfen","Review monitoring gap")}</p>
      {row.hold_until&&<p className="text-sm">{t("Frist:","Deadline:")} {new Date(row.hold_until*1000).toLocaleString(de?"de-DE":"en-GB")}</p>}
      {row.status==="awaiting_manual"&&<label className="block text-sm">{t("Beide Boosts bestehen seit","Both boosts have been active since")}<input className="mt-2 block w-full rounded-lg border border-white/15 bg-black/20 p-3" type="datetime-local" value={form.since||""} onChange={e=>update({since:e.target.value})}/></label>}
      <label className="block text-sm">{t("Prüfnotiz / Grund bei Entzug","Verification note / reason for revocation")}<textarea value={form.note||""} maxLength={500} onChange={e=>update({note:e.target.value})} className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 p-3"/></label>
      <label className="flex items-start gap-2 text-sm"><DashboardToggle className="mt-1" checked={!!form.verified} onChange={e=>update({verified:e.target.checked})}/><span>{t("Ich habe die tatsächliche Boost-Zuordnung und die erforderliche Dauer geprüft. Ein Entzug beendet nur diese Boost-Prämie.","I have verified the actual boost assignment and required duration. Revocation affects only this boost reward.")}</span></label>
      <div className="flex flex-wrap gap-3"><button disabled={!!busy||!form.verified||(row.status==="awaiting_manual"&&!form.since)||(row.status==="active"&&Date.now()/1000<row.hold_until)} onClick={()=>void save(row.id,row.status==="awaiting_manual"?"approve":"qualify")} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-emerald-200 disabled:opacity-40">{row.status==="awaiting_manual"?t("Fünf Monate freischalten","Activate five months"):t("28 Tage bestätigt – Prämie sichern","28 days verified — confirm reward")}</button>
      <button disabled={!!busy||!form.verified} onClick={()=>{if(window.confirm(t("Diese Boost-Prämie wirklich beenden?","End this boost reward?")))void save(row.id,"reject");}} className="rounded-lg border border-red-400/30 px-3 py-2 text-red-200 disabled:opacity-40">{t("Prämie entziehen","Revoke reward")}</button></div>
      <p className="break-all text-xs text-neutral-500">{row.id}</p>
    </article>;})}
  </section>;
}
