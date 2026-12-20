"use client";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { WebsiteSelect } from "@/components/ui/website-select";
import { DashboardHeadingContent } from "./dashboard-page-header";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import { useEffect, useRef, useState } from "react";
import { SettingsFormActions } from "./settings-form-actions";
import { ExternalLink, Gamepad2, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { NicknamesOverview,NicknameSettings } from "@/lib/nicknames";
import styles from "./claudex.module.css";
import look from "./case-menu.module.css";

const defaults:NicknameSettings={enabled:false,channel_id:null,show_list:false};
const clean=(value:NicknameSettings)=>({enabled:value.enabled,channel_id:value.channel_id,show_list:value.show_list});
export function NicknamesPanel({guildId}:{guildId:string}) {
  const ask = useDashboardConfirmation();
  const {language}=useLanguage();
  const t=(de:string,en:string)=>language==='de'?de:en;
  const [data,setData]=useState<NicknamesOverview|null>(null);
  const [draft,setDraft]=useState(defaults);
  const [page,setPage]=useState(0);
  const [revision,setRevision]=useState(0);
  const [saving,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const running=useRef(false);
  const dirty=JSON.stringify(draft)!==JSON.stringify(data?clean(data.settings):defaults);
  const [refreshing, setRefreshing] = useState(false);
  const busy = saving || refreshing;
  function refresh() {
    if (busy || dirty) return;
    setRefreshing(true);
    setRevision(n => n + 1);
  }

  const blocked = draft.enabled && !draft.channel_id
    ? t("Wähle einen Kanal für das Panel.", "Select a channel for the panel.") : "";

  useEffect(()=>{
    let cancelled=false;const controller=new AbortController();
    api.nicknames(guildId,page,controller.signal).then(value=>{if(!cancelled){setData(value);setDraft(clean(value.settings));setError('');}}).catch(err=>{
      if(!cancelled)setError(err.status===404?t('Aktualisiere den Hauptbot mit der neuen Startdatei, um Nicknames zu nutzen.','Update the main bot using the new starter to use Nicknames.'):err.message);
    }).finally(()=>{ if (!cancelled) setRefreshing(false); });
    return ()=>{cancelled=true;controller.abort();};
  // The page keeps unsaved inputs when only the website language changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[guildId,page,revision]);
  const run=async(action:()=>Promise<NicknamesOverview>,message:string)=>{
    if(running.current || busy)return;
    running.current=true;setBusy(true);setError('');setNotice('');
    try{const value=await action();setData(value);setDraft(clean(value.settings));if(page!==value.records.page)setRefreshing(true);setPage(value.records.page);setNotice(message);}
    catch(err:unknown){setError(err instanceof Error?err.message:t('Aktion fehlgeschlagen.','Action failed.'));}
    finally{running.current=false;setBusy(false);}
  };
  return <section className={styles.page} data-no-translate="true" aria-busy={busy}>
    <DashboardHeadingContent><header className={styles.intro}><div><div className={styles.eyebrow}>CLOUDTIX · ROBLOX</div><h1>Nicknames</h1><p>{t('Ein Discord-Konto. Ein Roblox-@Name. Klar zugeordnet.','One Discord account. One Roblox @username. Clearly linked.')}</p></div><span className={styles.badge}>{t('Kostenlos für jeden Server','Free for every server')}</span></header></DashboardHeadingContent>
    {error&&!dirty&&<div role="alert" className={styles.error}>{error}<button className={styles.secondary} style={{marginLeft:12}} disabled={busy} onClick={refresh}>{t('Erneut laden','Retry')}</button></div>}
    {notice&&!dirty&&<div role="status" className={styles.success}>{notice}</div>}
    {!data&&!error&&<p className={styles.loading}>{t('Nicknames wird geladen …','Loading Nicknames …')}</p>}
    {data&&<><div className={styles.grid}><form className={styles.card} onSubmit={e=>{e.preventDefault();if(blocked)return;void run(()=>api.saveNicknames(guildId,draft),draft.enabled?t('Gespeichert. Das Nicknames-Panel ist aktualisiert.','Saved. The Nicknames panel has been updated.'):t('Gespeichert. Nicknames ist deaktiviert.','Saved. Nicknames is disabled.'));}}>
      <h2><Gamepad2 size={20}/>{t('Dein Roblox-Panel','Your Roblox panel')}</h2><p className={styles.muted}>{t('Mitglieder geben ihren @Benutzernamen ein, sehen Avatar und Profil und bestätigen mit Ja. Erst dann wird gespeichert.','Members enter their @username, see their avatar and profile, and confirm with Yes. Only then is the link saved.')}</p>
      {!data.module_enabled&&<div className={styles.warning}>{t('Aktiviere den Modulschalter für Nicknames, um das Panel zu verwenden.','Enable the Nicknames module switch to use this panel.')}</div>}
      <fieldset disabled={busy} style={{border:0,margin:0,padding:0}}>
        <label className={styles.toggle}><DashboardToggle checked={draft.enabled} disabled={!data.module_enabled} onChange={e=>setDraft(p=>({...p,enabled:e.target.checked}))}/>{t('Nicknames aktivieren','Enable Nicknames')}</label>
        <label>{t('Panel-Kanal','Panel channel')}<WebsiteSelect value={draft.channel_id||''} onChange={e=>setDraft(p=>({...p,channel_id:e.target.value||null}))}><option value="">{t('Textkanal auswählen','Select text channel')}</option>{data.channels.map(c=><option key={c.id} translate="no" value={c.id}>#{c.name}</option>)}</WebsiteSelect></label>
        <label className={styles.toggle}><DashboardToggle checked={draft.show_list} onChange={e=>setDraft(p=>({...p,show_list:e.target.checked}))}/><span>{t('Zuordnungsliste über dem Panel anzeigen','Show account list above the panel')}<small className={styles.muted} style={{display:'block'}}>{t('Discord-Mitglied und Roblox-Profil erscheinen nach Bestätigung in einer blätterbaren Liste.','After confirmation, the Discord member and Roblox profile appear in a paginated list.')}</small></span></label>
        <div className={look.notice}>{t('Nein bricht ohne Speichern ab. Mitglieder können ihre eigene Zuordnung erneut eintragen. Das System verändert keine Discord-Spitznamen.','No cancels without saving. Members can register their own link again. This system does not change Discord nicknames.')}</div>
        <SettingsFormActions dirty={dirty} busy={busy} blocked={blocked} error={dirty ? error : ""}
          submitLabel={t('Speichern und Panel aktualisieren','Save and update panel')} allowRepeat
          onDiscard={()=>{setDraft(clean(data.settings));setNotice('');setError('');}}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={refresh}>
            <RefreshCw size={15} aria-hidden />{t('Aktualisieren','Refresh')}
          </button>
        </SettingsFormActions>
      </fieldset>
      {data.panel?.panel_id&&<p className={styles.muted} style={{marginTop:20,marginBottom:0}}><a className="ct-dashboard-text-link" href={`https://discord.com/channels/${guildId}/${data.panel.channel_id}/${data.panel.panel_id}`} target="_blank" rel="noreferrer">{t('Panel in Discord öffnen','Open panel in Discord')} ↗</a></p>}
      {data.panel?.error&&<div role="status" className={styles.warning}>{t('Die letzte Panel-Aktualisierung ist fehlgeschlagen. Kanal prüfen; der Bot versucht es erneut.','The last panel update failed. Check the channel; the bot will retry.')} ({data.panel.error})</div>}
    </form><aside className={styles.column}><section className={styles.card}><div className={styles.eyebrow}>{t('DEIN ABLAUF IN DISCORD','YOUR DISCORD FLOW')}</div><div data-discord-preview className={look.preview}><h3><Gamepad2 size={20}/>{t('Nickname eintragen','Register nickname')}</h3><p>{t('Roblox-@Namen angeben, Profil prüfen und bestätigen.','Enter your Roblox @username, check the profile and confirm.')}</p><span className={styles.secondary}>{t('Nickname angeben','Enter nickname')}</span><div className={look.footer}>☁ CLOUDTIX</div></div><ol className={look.steps} style={{marginTop:24}}><li>{t('Benutzername ins Formular eingeben','Enter username in the form')}</li><li>{t('Avatar, @Name und Profil-Link nur für dich','Avatar, @username and profile link shown only to you')}</li><li>{t('Ja speichert. Nein bricht ab.','Yes saves. No cancels.')}</li></ol></section><section className={styles.card}><h2>{t('Für alle. Ohne Freischaltung.','For everyone. No approval needed.')}</h2><p className={styles.muted}>{t('Kein Premium und keine Beta nötig. Das eigene CloudTIX-Werbebanner bleibt immer in den Nachrichten.','No Premium or Beta required. The CloudTIX advertising banner always stays in the messages.')}</p><small className={styles.muted}>{t('Die Bestätigung ist eine Eigenangabe, kein Nachweis über den Besitz des Roblox-Kontos.','Confirmation is self-reported, not proof of Roblox account ownership.')}</small></section></aside></div>
    <section className={styles.card} style={{marginTop:24}}><div className={styles.row}><h2>{t('Gespeicherte Zuordnungen','Saved account links')}</h2><span className={styles.badge}>{data.records.total}</span></div>
      {!data.records.items.length&&<p className={styles.muted}>{t('Noch keine bestätigten Nicknames.','No confirmed nicknames yet.')}</p>}
      {data.records.items.map(row=><article className={look.server} key={row.user_id}><div><strong>@{row.discord_name}</strong><code>Discord: {row.user_id}</code><a data-no-translate className="ct-dashboard-text-link" href={`https://www.roblox.com/users/${row.roblox_id}/profile`} target="_blank" rel="noreferrer">@{row.name} <ExternalLink size={12} style={{display:'inline'}}/></a></div><button className={styles.secondary} disabled={busy||dirty} aria-label={t('Zuordnung entfernen','Remove link')} onClick={async ()=>{if(await ask({ message: t('Diese Zuordnung entfernen?','Remove this account link?'), confirmLabel: "Entfernen", destructive: true }))void run(()=>api.removeNickname(guildId,row.user_id),t('Zuordnung entfernt.','Account link removed.'));}}><Trash2 size={15}/></button></article>)}
      <div className={styles.actions}><button className={styles.secondary} disabled={busy||dirty||data.records.page===0} onClick={()=>{setRefreshing(true);setPage(n=>Math.max(0,n-1));}}>{t('Zurück','Previous')}</button><span className={styles.muted}>{data.records.page+1}/{data.records.pages}</span><button className={styles.secondary} disabled={busy||dirty||data.records.page+1>=data.records.pages} onClick={()=>{setRefreshing(true);setPage(n=>n+1);}}>{t('Weiter','Next')}</button></div>
    </section></>}
  </section>;
}
