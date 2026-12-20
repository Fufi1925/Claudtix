"use client";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Download, Loader2, RefreshCw } from "lucide-react";
import { boostMessage } from "@/lib/premium-boost-copy";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";

export function PremiumBoosts({ onChanged, hasPremium=false }: {onChanged?: () => void; hasPremium?: boolean}) {
  const ask = useDashboardConfirmation();
  const de = useWebsiteLocale().startsWith("de");
  const language = de ? "de" : "en";
  const t = (a:string,b:string) => de ? a : b;
  const [data,setData] = useState<any>(null);
  const [plan,setPlan] = useState("one");
  const [checks,setChecks] = useState<Record<string,boolean>>({});
  const [busy,setBusy] = useState(false);
  const load = useCallback(async () => { try {setData(await api.getBoostPremium(language));} catch {toast.error(de?"Boost-Premium konnte nicht geladen werden.":"Could not load Boost Premium.");} },[language,de]);
  useEffect(()=>{void load();const timer=setInterval(()=>{if(!document.hidden)void load();},15000);return()=>clearInterval(timer);},[load]);
  const run = async (task:()=>Promise<void>) => {setBusy(true);try{await task();await load();onChanged?.();}catch(error:any){toast.error(boostMessage(error?.message||t("Die Aktion ist fehlgeschlagen.","The action failed."),de));}finally{setBusy(false);}};
  const date = (ts:number) => new Date(ts*1000).toLocaleString(de?"de-DE":"en-GB");
  const states:Record<string,string> = {
    awaiting_boost:t("Wartet auf Boost","Awaiting boost"),awaiting_manual:t("Wartet auf Team-Prüfung","Awaiting staff verification"),
    active:t("Premium aktiv · Haltefrist läuft","Premium active · holding period running"),qualified:t("Haltefrist erfüllt","Holding period fulfilled"),
    manual_review:t("Abschlussprüfung durch das Team erforderlich","Final staff verification required"),revoked:t("Prämie beendet","Reward revoked"),
    verification_gap:t("Prämie ausgesetzt · Support-Prüfung nötig","Reward suspended · support verification required"),withdrawn:t("Widerrufen","Withdrawn"),
    expired:t("Abgelaufen","Expired"),cancelled:t("Beendet","Cancelled"),
  };
  const download = async(id:string) => {const receipt=await api.boostPremiumConfirmation(id);const url=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=`premium-boost-${id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  if(!data)return <section data-no-translate className="rounded-3xl border border-white/10 p-6"><button onClick={()=>void load()}>{t("Boost-Premium laden","Load Boost Premium")}</button></section>;
  const selected=data.plans.find((item:any)=>item.id===plan);
  const pending=data.orders.some((order:any)=>["awaiting_boost","awaiting_manual","active","manual_review"].includes(order.status));
  return <section data-no-translate data-premium-boosts className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl font-bold">{t("Premium durch Server-Boosts","Premium through server boosts")}</h3><p className="mt-2 text-sm text-neutral-400">{t("Booste unseren Support-Server. Deine Prämie gehört deinem Konto und enthält drei Serverplätze.","Boost our support server. Your reward belongs to your account and includes three server slots.")}</p></div><button disabled={busy} onClick={()=>void run(async()=>{setData(await api.checkBoostPremium(language));})} className="inline-flex items-center gap-2 rounded-xl border border-white/15 p-3"><RefreshCw size={16}/>{t("Boost prüfen","Check boost")}</button></header>
    <div className="grid gap-3 sm:grid-cols-2">{data.plans.map((item:any)=><button type="button" disabled={busy||pending||hasPremium} key={item.id} aria-pressed={plan===item.id} onClick={()=>{setPlan(item.id);setChecks({});}} className={`rounded-2xl border p-5 text-left ${plan===item.id?"border-white/60 bg-white/5":"border-white/10"}`}>
      <strong className="text-xl">{item.months} {t("Monate Premium","months of Premium")}</strong><p className="mt-2">{item.boosts} {item.boosts===1?t("Server-Boost","server boost"):t("Server-Boosts","server boosts")}</p><p className="mt-2 text-xs text-neutral-400">{t("Mindestens 28 Tage halten","Keep for at least 28 days")} · {item.manual?t("Manuelle Prüfung","Manual verification"):t("Automatische Prüfung","Automatic verification")}</p>
    </button>)}</div>
    {!data.enabled&&<p role="status" className="rounded-xl border border-amber-400/20 p-4 text-sm text-amber-200">{t("Die Boost-Einlösung wird nach der Discord-Einrichtung freigegeben. Booste bis dahin nicht in Erwartung dieser Prämie.","Boost redemption will open after Discord setup. Do not boost expecting this reward until then.")}</p>}
    {hasPremium&&!pending&&<p className="text-sm text-neutral-400">{t("Du hast bereits aktives Premium. Eine neue Boost-Prämie ist nach dessen Ablauf möglich.","You already have active Premium. Redeem a new boost reward after it expires.")}</p>}
    {!pending&&!hasPremium&&!selected&&<p role="status">{t("Zurzeit ist kein Boost-Angebot verfügbar.","No boost offer is available right now.")}</p>}
    {!pending&&!hasPremium&&selected&&<>
      <div className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-6 text-neutral-300">
        <p className="font-bold text-white">{selected.months} {t("Kalendermonate Premium für","calendar months of Premium for")} {selected.boosts} {t("Server-Boost(s)","server boost(s)")} · {t("Support-Server","Support server")}</p>
        {["summary","holding","verification","costs","withdrawal","reuse"].map(key=><p key={key}>{data.terms[key]}</p>)}
        <p>{data.terms.operator} · {data.terms.address} · <a href={`mailto:${data.terms.email}`} className="underline">{data.terms.email}</a></p>
        <p><Link className="underline" href="/terms">{t("Bedingungen","Terms")}</Link> · <Link className="underline" href="/privacy">{t("Datenschutz","Privacy")}</Link></p>
        <p>{t("Registrierung 21 Tage gültig. Ohne sofortigen Beginn erfolgt die Freischaltung frühestens nach 14 Tagen; der Boost muss dann weiterhin nachweisbar sein.","Registration is valid for 21 days. Without immediate start, activation occurs after at least 14 days; boosting must still be verifiable then.")}</p>
      </div>
      <fieldset disabled={busy} className="space-y-3 text-sm">{[
        ["terms",t("Ich habe Angebot, Betreiberangaben, Bedingungen und Widerrufshinweise gelesen und akzeptiere die Einlösung.","I have read the offer, operator details, terms and withdrawal information, and accept this redemption.")],
        ["costs",t("Ich bestätige die Gegenleistung in Server-Boosts und habe verstanden, dass Discord dafür Kosten und eigene Abonnements vorsehen kann.","I confirm the consideration in server boosts and understand that Discord may charge for boosts or subscriptions.")],
        ["holding",t("Ich halte die erforderlichen Boosts mindestens 28 Tage. Bei vorzeitigem Entzug endet die Boost-Prämie; zwei Boosts werden zusätzlich vom Team geprüft.","I will keep the required boosts for at least 28 days. Early removal ends the boost reward; two boosts also require staff verification.")],
        ["immediate",t("Optional: Ich verlange die sofortige Freischaltung vor Ablauf der Widerrufsfrist. Mein gesetzliches Widerrufsrecht bleibt nach den beschriebenen Voraussetzungen bestehen.","Optional: I request immediate activation before the withdrawal period ends. My statutory withdrawal right remains subject to the conditions described above.")],
      ].map(([key,label])=><label key={key} className="flex items-start gap-3"><DashboardToggle className="mt-1 h-4 w-4 shrink-0" checked={!!checks[key]} onChange={e=>setChecks(old=>({...old,[key]:e.target.checked}))}/><span>{label}</span></label>)}</fieldset>
      <p className="text-sm font-semibold">{t("Gegenleistung:","Consideration:")} {selected.boosts} {t("Server-Boost(s). Kostenpflichtige Boosts bestätigst du separat bei Discord. Hier zieht CloudTIX kein Geld ein.","server boost(s). Confirm any paid boost purchase separately at Discord. CloudTIX does not collect money here.")}</p>
      <button type="button" disabled={busy||!data.enabled||!["terms","costs","holding"].every(key=>checks[key])} onClick={()=>void run(async()=>{const result=await api.createBoostPremium(plan,language,{version:data.terms.version,...checks,immediate:!!checks.immediate});window.location.assign(result.support_invite);toast.success(t("Einlösung registriert. Öffne den Support-Server zum Boosten.","Redemption registered. Open the support server to boost."));})} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-black disabled:opacity-40">{busy?<Loader2 size={16} className="animate-spin"/>:<ArrowUpRight size={16}/>}{t("Boost-Prämie verbindlich einlösen","Redeem boost reward")}</button>
    </>}
    {data.orders.length>0&&<div className="space-y-3 border-t border-white/10 pt-5"><h4 className="font-bold">{t("Deine Einlösungen","Your redemptions")}</h4>{data.orders.map((order:any)=><article key={order.id} className="space-y-2 rounded-2xl border border-white/10 p-4">
      <strong>{order.months} {t("Monate","months")} · {order.boosts} Boost(s)</strong><p>{states[order.status]||order.status}</p>
      {order.hold_until&&<p className="text-sm text-neutral-400">{t("Mindesthaltezeit bis","Minimum holding period until")} {date(order.hold_until)}</p>}
      {order.premium_expires_at&&<p className="text-sm text-neutral-400">{t("Premium bis","Premium until")} {date(order.premium_expires_at)}</p>}
      {order.reason&&<p className="text-sm text-amber-200">{boostMessage(order.reason,de)}</p>}
      <div className="flex flex-wrap gap-3 text-sm"><button disabled={busy} onClick={()=>void run(()=>download(order.id))} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2"><Download size={14}/>{t("Bestätigung herunterladen","Download confirmation")}</button>
        {["awaiting_boost","awaiting_manual"].includes(order.status)&&<a className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2" href={data.support_invite} target="_blank" rel="noreferrer"><ArrowUpRight size={14}/>{t("Support-Server öffnen","Open support server")}</a>}
        {order.status!=="withdrawn"&&Date.now()/1000<=order.created_at+14*86400&&<button disabled={busy} onClick={async ()=>{if(await ask({ message: t("Diese Boost-Prämie wirklich widerrufen? Discord-Abonnements werden dadurch nicht gekündigt.","Withdraw this boost reward? This does not cancel Discord subscriptions."), confirmLabel: "Widerrufen", destructive: true }))void run(async()=>{await api.withdrawBoostPremium(order.id);});}} className="rounded-lg border border-red-400/30 px-3 py-2 text-red-200">{t("Prämie widerrufen","Withdraw reward")}</button>}
      </div><p className="break-all text-xs text-neutral-500">{order.id}</p>
    </article>)}</div>}
  </section>;
}
