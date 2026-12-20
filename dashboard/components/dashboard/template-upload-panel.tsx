"use client";

import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { WebsiteSelect } from "@/components/ui/website-select";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, FolderUp, Globe2, Loader2, Lock, RefreshCw, ScanLine, ShieldCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { FeaturePicker, Option, Stats, Structure, useTemplateLocale, type Feature, type TemplateEntry } from "./template-workspace";
import styles from "./template-workspace.module.css";

export function TemplateUploadPanel({ guildId }: { guildId: string }) {
  const ask = useDashboardConfirmation();
  const { t, message } = useTemplateLocale();
  const [scan, setScan] = useState<any>(null);
  const [own, setOwn] = useState<TemplateEntry[]>([]);
  const [busy, setBusy] = useState("");
  const [loadingOwn, setLoadingOwn] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [include, setInclude] = useState({ roles: true, channels: true, permissions: true, features: true, media: false });
  const [featureKeys, setFeatureKeys] = useState<Record<string, boolean>>({});
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "key" | "private">("public");
  const [publishedWarnings, setPublishedWarnings] = useState<string[]>([]);
  const [issuedKey, setIssuedKey] = useState("");
  const [keys, setKeys] = useState<Record<number, string>>({});
  const [limit, setLimit] = useState(10);
  const activeGuild = useRef(guildId);
  const lock = useRef(false);
  activeGuild.current = guildId;
  const loadOwn = useCallback(async () => {
    const requested = guildId;
    try {
      const answer = await api.templateList(guildId);
      if (activeGuild.current !== requested) return;
      setOwn(answer?.own || []); setLimit(answer?.limits?.max_per_guild || 10); setListError("");
    } catch (e: any) { if (activeGuild.current === requested) setListError(e.message); }
    finally { if (activeGuild.current === requested) setLoadingOwn(false); }
  }, [guildId]);
  useEffect(() => {
    activeGuild.current = guildId; lock.current = false; setInclude({ roles: true, channels: true, permissions: true, features: true, media: false }); setVisibility("public"); setScan(null); setOwn([]); setBusy(""); setName(""); setDescription(""); setError(""); setKeys({}); setIssuedKey(""); setFeatureKeys({}); setLoadingOwn(true); setPublishedWarnings([]);
    void loadOwn();
    return () => { activeGuild.current = ""; };
  }, [guildId, loadOwn]);

  const features: Feature[] = scan?.preview?.features || [];
  const selectedFeatures = features.filter(f => featureKeys[f.key]);
  const selected = { channels: include.channels ? scan?.counts?.channels || 0 : 0, categories: include.channels ? scan?.counts?.categories || 0 : 0, roles: include.roles ? scan?.counts?.roles || 0 : 0, features: include.features ? selectedFeatures.length : 0 };
  const maxName = scan?.limits?.max_name || 80;
  const maxDescription = scan?.limits?.max_description || 500;
  const hasSelection = !!(selected.channels || selected.categories || selected.roles || selected.features);
  const ready = !!scan && !!name.trim() && name.length <= maxName && description.length <= maxDescription && own.length < limit && hasSelection;
  const reason = !scan ? t("Lies zuerst deinen Server ein.", "Scan your server first.") : !name.trim() ? t("Gib deiner Vorlage einen Namen.", "Give your template a name.") : own.length >= limit ? t("Dein Vorlagen-Kontingent ist voll.", "Your template quota is full.") : !hasSelection ? t("Wähle mindestens einen Inhalt aus.", "Select at least one item.") : "";

  async function run(action: string, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(action); setError("");
    try { await task(); } catch (e: any) { if (activeGuild.current === guildId) setError(e.message || t("Die Aktion ist fehlgeschlagen.", "The action failed.")); }
    finally { if (activeGuild.current === guildId) { lock.current = false; setBusy(""); } }
  }
  function runScan() { void run("scan", async () => {
    const answer = await api.templateScan(guildId);
    if (activeGuild.current !== guildId) return;
    setScan(answer); setLimit(answer.limits?.max_per_guild || 10);
    setFeatureKeys(Object.fromEntries((answer.preview?.features || []).map((f: Feature) => [f.key, true])));
    setName(old => old || answer.preview?.name || "");
  }); }
  function publish() { if (!ready) return; void run("publish", async () => {
    const answer = await api.templateUpload(guildId, { name: name.trim(), description: description.trim(), visibility, include, feature_keys: featureKeys });
    if (activeGuild.current !== guildId) return;
    setIssuedKey(answer.key || ""); setPublishedWarnings(answer.warnings || []);
    toast.success(t("Vorlage gespeichert.", "Template saved."));
    setScan(null); setName(""); setDescription("");
    await loadOwn();
  }); }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); toast.success(t("Code kopiert.", "Code copied.")); }
    catch { toast.error(t("Kopieren nicht möglich. Markiere den Code zum Kopieren.", "Could not copy. Select the code to copy it manually.")); }
  }
  function reveal(entry: TemplateEntry) { void run(`key-${entry.id}`, async () => {
    if (keys[entry.id] !== undefined) { setKeys(old => { const next = { ...old }; delete next[entry.id]; return next; }); return; }
    const answer = await api.templateKey(guildId, entry.id);
    if (activeGuild.current !== guildId) return;
    if (!answer.key) throw new Error(answer.reason);
    setKeys(old => ({ ...old, [entry.id]: answer.key }));
  }); }
  async function remove(entry: TemplateEntry) {
    if (!await ask({ message: t(`Vorlage „${entry.name}“ löschen? Dein Discord-Server bleibt bestehen.`, `Delete template “${entry.name}”? Your Discord server is kept.`), confirmLabel: "Löschen", destructive: true })) return;
    void run(`remove-${entry.id}`, async () => { await api.templateDelete(guildId, entry.id); await loadOwn(); });
  }

  return <div className={styles.page}>
    <DashboardPrimaryAction><button type="button" className={`${styles.button} ${styles.primary}`} onClick={publish} disabled={!!busy || !ready}>{busy === "publish" ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}{t("Vorlage veröffentlichen", "Publish template")}</button></DashboardPrimaryAction>
    {error && <div className={`${styles.notice} ${styles.alert}`} role="alert">{message(error)}</div>}
    {publishedWarnings.map((warning, i) => <p key={i} className={styles.notice}>{message(warning)}</p>)}
    {issuedKey && <section className={styles.card}><div className={styles.heading}><span className={styles.icon}><Check size={18} /></span><div><h2>{t("Deine Vorlage ist bereit", "Your template is ready")}</h2><p className={styles.hint}>{t("Teile diesen Zugangscode mit den Personen, die deine Vorlage öffnen dürfen. Du kannst ihn unten erneut anzeigen.", "Share this access code with the people who may open your template. You can reveal it again below.")}</p></div></div><div className={styles.toolbar}><code className={styles.key}>{issuedKey}</code><button type="button" className={styles.button} onClick={() => void copy(issuedKey)}><Copy size={14} />{t("Kopieren", "Copy")}</button><button type="button" className={styles.button} onClick={() => setIssuedKey("")}>{t("Ausblenden", "Hide")}</button></div></section>}
    <section className={`${styles.card} ${styles.hero}`}><div><p className={styles.eyebrow}>{t("Dein Server als Ausgangspunkt", "Start with your server")}</p><h2>{t("Eine gute Einrichtung weitergeben", "Share a great setup")}</h2><p className={styles.hint}>{t("Struktur, Nachrichten und aktuelle Modul-Einstellungen auswählen. Du siehst vor dem Teilen, was enthalten ist.", "Choose the structure, messages and current module settings. See what is included before sharing.")}</p></div><button type="button" className={`${styles.button} ${!scan ? styles.primary : ""}`} disabled={!!busy} onClick={runScan}>{busy === "scan" ? <Loader2 size={16} className="animate-spin" /> : <ScanLine size={16} />}{scan ? t("Erneut einlesen", "Scan again") : t("Server einlesen", "Scan server")}</button></section>
    <Stats counts={scan ? selected : {}} />
    <div className={styles.layout}>
      <div className={styles.stack}>
        <section className={styles.card}><div className={styles.heading}><span className={styles.icon}><FolderUp size={17} /></span><div><h2>{t("Inhalt der Vorlage", "Template content")}</h2><p className={styles.hint}>{t("Wähle den Aufbau und die Funktionen, die du teilen möchtest.", "Choose the structure and modules you want to share.")}</p></div></div>
          {!scan ? <div className={styles.empty}><ScanLine size={26} /><h3>{t("Dein Server ist noch nicht eingelesen", "Your server has not been scanned yet")}</h3><p className={styles.hint}>{t("Der Scan liest deine Einrichtung. Er verändert keine Kanäle oder Rollen.", "Scanning reads your setup. It does not change channels or roles.")}</p><button type="button" className={styles.button} disabled={!!busy} onClick={runScan}>{t("Jetzt einlesen", "Scan now")}</button></div> : <fieldset className={styles.fieldset} disabled={!!busy}>
            <div className={styles.options}><Option checked={include.channels} onChange={channels => setInclude(old => ({ ...old, channels }))} title={t("Kategorien & Kanäle", "Categories & channels")} hint={t("Namen, Reihenfolge, Kanaltypen und Einstellungen.", "Names, order, channel types and settings.")} /><Option checked={include.roles} onChange={roles => setInclude(old => ({ ...old, roles }))} title={t("Rollen", "Roles")} hint={t("Rollen mit Namen, Farben und Anzeigeoptionen.", "Roles with their names, colours and display options.")} /><Option checked={include.permissions} onChange={permissions => setInclude(old => ({ ...old, permissions }))} title={t("Berechtigungen", "Permissions")} hint={t("Rollenrechte und abweichende Rechte der ausgewählten Kanäle.", "Role permissions and overrides for the selected channels.")} disabled={!include.channels && !include.roles} /></div>
            <details className={styles.group}><summary><Eye size={14} />{t("Struktur ansehen", "View structure")}</summary><Structure payload={scan.preview} /></details>
            <Option checked={include.features} onChange={features => setInclude(old => ({ ...old, features }))} title={t("Modul-Einstellungen", "Module settings")} hint={t("Auch Sticky Components v2, Tickets, Verify-Sicherheit, Team und Support-Einstellungen.", "Includes Sticky Components v2, tickets, verification security, team and support settings.")} />
            {include.features && <><FeaturePicker features={features} chosen={featureKeys} onChange={setFeatureKeys} /><Option checked={include.media} onChange={media => setInclude(old => ({ ...old, media }))} title={t("Eigene Bilder & GIFs einschließen", "Include uploaded images & GIFs")} hint={t("Teilt auch hochgeladene Teamlisten- und Team-Update-Bilder. Bis 8 MiB je Datei und 16 MiB insgesamt. Öffentliche Bildlinks werden immer mit übernommen.", "Also shares uploaded team list and team update images. Up to 8 MiB per file and 16 MiB total. Public image links are always included.")} /></>}
          </fieldset>}
        </section>
        <section className={styles.card}><div className={styles.heading}><span className={styles.icon}><Globe2 size={17} /></span><div><h2>{t("Name & Freigabe", "Name & access")}</h2><p className={styles.hint}>{t("Beschreibe kurz, für welche Community sich die Vorlage eignet.", "Briefly describe which community the template is suitable for.")}</p></div></div><fieldset className={styles.fieldset} disabled={!!busy}>
          <label className={styles.field}>{t("Name", "Name")}<input className={styles.input} maxLength={maxName} value={name} onChange={e => setName(e.target.value)} placeholder={t("z. B. Community mit Support & Team", "e.g. Community with support & team")} /><small className={styles.hint}>{name.length}/{maxName}</small></label>
          <label className={styles.field}>{t("Beschreibung", "Description")}<textarea className={styles.input} rows={3} maxLength={maxDescription} value={description} onChange={e => setDescription(e.target.value)} placeholder={t("Was macht diese Vorlage besonders?", "What makes this template useful?")} /><small className={styles.hint}>{description.length}/{maxDescription}</small></label>
          <label className={styles.field}>{t("Wer darf die Vorlage sehen?", "Who can access this template?")}<WebsiteSelect className={styles.input} value={visibility} onChange={e => setVisibility(e.target.value as typeof visibility)}><option value="public">{t("Öffentlich · in der Community entdecken", "Public · discover in the community")}</option><option value="key">{t("Mit Zugangscode · nur mit deinem Code öffnen", "Access code · open with your code")}</option><option value="private">{t("Privat · nur für diesen Server", "Private · only for this server")}</option></WebsiteSelect></label>
        </fieldset></section>
      </div>
      <aside className={styles.aside}><section className={styles.card}><p className={styles.eyebrow}>{t("Zusammenfassung", "Summary")}</p><h2>{name.trim() || t("Deine neue Vorlage", "Your new template")}</h2><div className={styles.summary}><div><span>{t("Inhalt", "Content")}</span><strong>{selected.channels} {t("Kanäle", "channels")} · {selected.roles} {t("Rollen", "roles")}</strong></div><div><span>{t("Funktionen", "Modules")}</span><strong>{selected.features}</strong></div><div><span>{t("Zugang", "Access")}</span><strong>{visibility === "key" ? t("Zugangscode", "Access code") : visibility === "private" ? t("Privat", "Private") : t("Öffentlich", "Public")}</strong></div><div><span>{t("Eigene Vorlagen", "Your templates")}</span><strong>{own.length}/{limit}</strong></div></div><button type="button" className={`${styles.button} ${styles.primary}`} disabled={!!busy || !ready} onClick={publish}>{busy === "publish" ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}{t("Veröffentlichen", "Publish")}</button>{reason && <p className={styles.hint} style={{ marginTop: 10 }}>{reason}</p>}</section>
        <section className={styles.notice}><ShieldCheck size={16} /><p>{t("Geteilt werden Einstellungen. Mitglieder, Schichten, Tickets, Aktivitätsantworten und Zugangsdaten gehören nicht zur Vorlage.", "Templates share settings. Members, shifts, tickets, activity responses and credentials are not included.")}</p></section>
        {scan?.warnings?.filter((text: string) => !text.includes("hochgeladene Bilder werden nur")).map((warning: string, index: number) => <p key={index} className={styles.notice}>{message(warning)}</p>)}
        <p className={styles.hint}>{t("Premium-Funktionen benötigen auch auf dem Zielserver Premium. Eigene Audiodateien werden dort erneut hochgeladen.", "Premium modules also require Premium on the destination server. Upload custom audio again on that server.")}</p>
      </aside>
    </div>
    <section className={styles.stack}><div className={styles.hero}><div><p className={styles.eyebrow}>{t("Deine Bibliothek", "Your library")}</p><h2>{t("Veröffentlichte Vorlagen", "Published templates")}</h2></div><button type="button" className={styles.button} disabled={!!busy || loadingOwn} onClick={() => void loadOwn()}><RefreshCw size={14} />{t("Aktualisieren", "Refresh")}</button></div>
      {listError && <div className={`${styles.notice} ${styles.alert}`} role="alert">{message(listError)}</div>}
      {loadingOwn ? <p className={styles.hint} role="status">{t("Bibliothek wird geladen …", "Loading your library …")}</p> : !own.length ? <div className={`${styles.card} ${styles.empty}`}><Upload size={25} /><p>{t("Hier erscheinen deine gespeicherten Vorlagen.", "Your saved templates will appear here.")}</p></div> : <div className={styles.catalog}>{own.map(entry => <article key={entry.id} className={`${styles.card} ${styles.template}`}><div className={styles.templateTop}><span className={styles.icon}>{entry.visibility === "public" ? <Globe2 size={17} /> : <Lock size={17} />}</span><div><h2>{entry.name}</h2><small>{entry.uses} {t("Übernahmen", "uses")}</small></div><span className={styles.badge}>{entry.visibility === "key" ? t("Mit Code", "With code") : entry.visibility === "private" ? t("Privat", "Private") : t("Öffentlich", "Public")}</span></div><p className={styles.description}>{entry.description || t("Keine Beschreibung hinterlegt.", "No description provided.")}</p>{entry.blocked && <p className={`${styles.notice} ${styles.alert}`}>{message(entry.blocked_reason || t("Diese Vorlage wurde gesperrt.", "This template has been blocked."))}</p>}{keys[entry.id] !== undefined && <div className={styles.toolbar}><code className={styles.key}>{keys[entry.id]}</code><button type="button" className={styles.button} onClick={() => void copy(keys[entry.id])}><Copy size={14} />{t("Kopieren", "Copy")}</button></div>}<div className={styles.templateActions}>{entry.visibility === "key" ? <button type="button" className={styles.button} disabled={!!busy} onClick={() => reveal(entry)}><Eye size={14} />{keys[entry.id] !== undefined ? t("Code ausblenden", "Hide code") : t("Code anzeigen", "Reveal code")}</button> : <span className={styles.hint}>#{entry.id}</span>}<button type="button" className={styles.button} disabled={!!busy} onClick={() => remove(entry)}><Trash2 size={14} />{t("Löschen", "Delete")}</button></div></article>)}</div>}
    </section>
  </div>;
}
