"use client";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { cssColor } from "@/lib/message-color";

import { MessageColorPicker } from "./design-color-picker";
import Link from "next/link";

import { WebsiteSelect } from "@/components/ui/website-select";
import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, Layers3, Loader2, Plus, RefreshCcw, Send, Trash2, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { RolePicker, ChannelPicker } from "./pickers";
import { EmojiOnly, EmojiText } from "./emoji-field";
import { DiscordEmoji } from "./discord-emoji";
import { Loading, StickySaveBar, useSaveGuard } from "./save-bar";
import styles from "./teamlist.module.css";

type Level = { id: string; name: string; emoji: string; show_count: boolean };
type Group = { role_id: string; section_key: string; emoji: string; label: string };
const groupDrafts = (groups: any[]): Group[] => groups.map(group => ({ role_id: String(group.role_id), section_key: group.section_key, emoji: group.emoji || "", label: group.label || "" }));
const snapshot = (config: any, groups: Group[]) => JSON.stringify({ config, groups });

export function TeamlistPanel({ guildId }: { guildId: string }) {
  const ask = useDashboardConfirmation();
  const t = useWebsiteText();
  const { language } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [saved, setSaved] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const busyRef = useRef(false);
  const [preview, setPreview] = useState<any>(null);
  const [previewError, setPreviewError] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [imageDraft, setImageDraft] = useState<{ data_url: string; name: string } | null | undefined>(undefined);
  const [imageReading, setImageReading] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageReader = useRef<FileReader | null>(null);
  useEffect(() => () => imageReader.current?.abort(), []);
  const dirty = Boolean(config && (saved !== snapshot(config, groups) || imageDraft !== undefined));
  const guard = useSaveGuard(dirty ? 1 : 0, "teamlist-save-bar");

  const accept = (answer: any) => {
    const next = answer.config;
    const entries = groupDrafts(answer.groups || []);
    setData(answer); setConfig(next); setGroups(entries); setSaved(snapshot(next, entries)); setImageDraft(undefined);
  };
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setPreview(null); setPreviewError("");
    api.teamlist(guildId).then(answer => {
      if (cancelled) return;
      if (!answer.config.message_id && !answer.groups.length) answer.config.language = language;
      accept(answer);
    }).catch(error => { if (!cancelled) toast.error(t(error.message || "Die Teamliste ließ sich nicht laden.")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // A locale switch must not replace an unsaved draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId, revision]);

  useEffect(() => {
    if (!config) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setPreviewBusy(true);
      api.teamlistPreview(guildId, { config, groups }, controller.signal).then(answer => {
        if (!cancelled) { setPreview(answer); setPreviewError(""); }
      }).catch(error => { if (!cancelled) setPreviewError(t(error.message || "Die Vorschau konnte nicht geladen werden.")); })
        .finally(() => { if (!cancelled) setPreviewBusy(false); });
    }, 500);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
  }, [guildId, config, groups, t]);

  const patch = (change: any) => setConfig((old: any) => ({ ...old, ...change }));
  const chooseImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type))
      return toast.error(t("Bitte PNG, JPEG, GIF oder WebP verwenden."));
    if (!file.size || file.size > (data?.limits?.max_image_bytes || 8 * 1024 * 1024))
      return toast.error(t("Das Bild oder GIF darf höchstens 8 MiB groß sein."));
    imageReader.current?.abort();
    const reader = new FileReader();
    imageReader.current = reader;
    setImageReading(true);
    reader.onload = () => {
      if (imageReader.current !== reader) return;
      setImageDraft({ data_url: String(reader.result), name: file.name });
      patch({ image_source: "upload", show_image: true });
      setImageReading(false);
    };
    reader.onerror = () => {
      if (imageReader.current !== reader) return;
      setImageReading(false); toast.error(t("Das Bild konnte nicht gelesen werden."));
    };
    reader.readAsDataURL(file);
  };
  const levels: Level[] = config?.sections || [];
  const roleOf = (id: string) => data?.roles?.find((role: any) => role.id === id);
  const used = new Set(groups.map(group => group.role_id));
  const freeRoles = (data?.roles || []).filter((role: any) => !used.has(role.id));
  const changeLevel = (id: string, change: Partial<Level>) => patch({ sections: levels.map(level => level.id === id ? { ...level, ...change } : level) });
  const changeRole = (id: string, change: Partial<Group>) => setGroups(old => old.map(group => group.role_id === id ? { ...group, ...change } : group));
  const moveLevel = (index: number, by: number) => {
    const next = [...levels]; const target = index + by;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patch({ sections: next });
  };
  const moveRole = (id: string, by: number) => {
    const current = groups.find(group => group.role_id === id);
    const siblings = groups.filter(group => group.section_key === current?.section_key);
    const index = siblings.findIndex(group => group.role_id === id);
    const other = siblings[index + by]; if (!other) return;
    const next = [...groups]; const a = next.findIndex(group => group.role_id === id); const b = next.findIndex(group => group.role_id === other.role_id);
    [next[a], next[b]] = [next[b], next[a]]; setGroups(next);
  };
  const removeLevel = (id: string) => {
    if (levels.length < 2) return;
    const next = levels.filter(level => level.id !== id);
    patch({ sections: next });
    setGroups(old => old.map(group => group.section_key === id ? { ...group, section_key: next[0].id } : group));
  };
  const applyDefault = async () => {
    if (imageReading) return;
    if (!await ask({ message: t("Das Standardlayout und die Anzeigeoptionen zurücksetzen? Rollen und Zielkanal bleiben erhalten."), confirmLabel: "Zurücksetzen", destructive: true })) return;
    const preset = { ...data.defaults, sections: data.defaults.sections.map((level: Level) => ({ ...level })) };
    setImageDraft(undefined);
    patch({ ...preset, channel_id: config.channel_id, message_id: config.message_id, enabled: config.enabled, language: config.language });
    setGroups(old => old.map(group => ({ ...group, section_key: preset.sections.some((level: Level) => level.id === group.section_key) ? group.section_key : preset.sections[0].id })));
  };
  const save = async (publish = false) => {
    if (busyRef.current || imageReading || !config) return;
    busyRef.current = true; setBusy(publish ? "publish" : "save");
    try {
      const draft = { config, groups, ...(imageDraft !== undefined ? { image_upload: imageDraft } : {}) };
      const answer = publish ? await api.teamlistPublish(guildId, draft) : await api.teamlistSave(guildId, draft);
      accept(answer); (answer.warnings || []).forEach((warning: string) => toast.warning(t(warning)));
      toast.success(t(publish ? "Die Teamliste wurde veröffentlicht oder aktualisiert." : "Teamliste gespeichert."));
    } catch (error: any) { toast.error(t(error.message || "Die Teamliste konnte nicht gespeichert werden.")); }
    finally { busyRef.current = false; setBusy(""); }
  };
  const remove = async () => {
    if (busyRef.current || imageReading || !await ask({ message: t("Alle verwalteten Teamlisten-Nachrichten und die Einrichtung entfernen?"), confirmLabel: "Entfernen", destructive: true })) return;
    busyRef.current = true; setBusy("remove");
    try { await api.teamlistRemove(guildId, true); setRevision(old => old + 1); toast.success(t("Teamliste entfernt.")); }
    catch (error: any) { toast.error(t(error.message || "Die Teamliste konnte nicht entfernt werden.")); }
    finally { busyRef.current = false; setBusy(""); }
  };

  if (loading) return <Loading />;
  if (!config) return <button type="button" className="cloudtix-workspace-action" onClick={() => setRevision(old => old + 1)}>{t("Erneut versuchen")}</button>;
  const invalid = !levels.length || levels.some(level => !level.name.trim()) || groups.some(group => !roleOf(group.role_id));
  const canPublish = !busy && !imageReading && !invalid && Boolean(config.channel_id) && groups.length > 0;
  const toggle = (key: string, label: string, hint: string, disabled = false) => <label className={styles.toggle} key={key}>
    <div><strong>{t(label)}</strong><p>{t(hint)}</p></div><DashboardToggle checked={Boolean(config[key])} disabled={Boolean(busy) || disabled} onChange={event => patch({ [key]: event.target.checked })} />
  </label>;
  const reorder = (up: () => void, down: () => void, first: boolean, last: boolean) => <div className={styles.reorder}>
    <button type="button" onClick={up} disabled={Boolean(busy) || first} title={t("Nach oben")} aria-label={t("Nach oben")}><ArrowUp size={15} /></button>
    <button type="button" onClick={down} disabled={Boolean(busy) || last} title={t("Nach unten")} aria-label={t("Nach unten")}><ArrowDown size={15} /></button>
  </div>;

  return <div className={styles.root}>
    <DashboardPrimaryAction><button type="button" disabled={!canPublish} className="cloudtix-workspace-action" onClick={() => save(true)}>
      {busy === "publish" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{t(config.message_id ? "Jetzt aktualisieren" : "Liste veröffentlichen")}
    </button></DashboardPrimaryAction>
    <div className={styles.summary}>
      <div><Layers3 size={18} /><strong>{levels.length}</strong><span>{t("Team-Ebenen")}</span></div>
      <div><Users size={18} /><strong>{groups.length}</strong><span>{t("Teamrollen")}</span></div>
      <div><Check size={18} /><strong>{preview?.total ?? "—"}</strong><span>{t("Eindeutige Mitglieder")}</span></div>
    </div>
    <div className={styles.layout}><div className={styles.editor}>
      <section className={styles.card}>
        <header className={styles.cardHeader}><div><h2>{t("Kanal und Darstellung")}</h2><p>{t("Übersichtliche Karten mit Ebenen, Rollen und eingerückten Mitgliedern.")}</p></div></header>
        <fieldset disabled={Boolean(busy)} className={styles.fields}>
          <div className={styles.full}><p className={styles.label}>{t("Zielkanal")}</p><ChannelPicker guildId={guildId} value={config.channel_id} options={data.channels} disabled={Boolean(busy)} placeholder={t("Textkanal auswählen")} onChange={id => patch({ channel_id: id || "" })} /></div>
          <div className={styles.full}><p className={styles.label}>{t("Überschrift")}</p><EmojiText value={config.title} onChange={title => patch({ title })} limit={200} disabled={Boolean(busy)} /></div>
          <p>{language === "de" ? "Die Liste folgt der Serversprache." : "The list uses the server language."} <Link className="ct-dashboard-text-link" href={`/dashboard/guild/${guildId}/setup`}>{language === "de" ? "Sprache ändern" : "Change language"}</Link></p>
          <div><span>{t("Kartenfarbe")}</span><MessageColorPicker label={t("Kartenfarbe")} value={config.colour} onChange={colour => patch({ colour })} /></div>
        </fieldset>
        <button type="button" disabled={Boolean(busy)} className={styles.textButton} onClick={applyDefault}><RefreshCcw size={14} />{t("Standardlayout übernehmen")}</button>
        {config.message_id && <p className={styles.note}>{t("Veröffentlichte Karten werden bearbeitet. Längere Listen werden automatisch aufgeteilt.")}</p>}
      </section>
      <section className={styles.card}>
        <header className={styles.cardHeader}><div><h2>{t("Bild oder GIF am Ende")}</h2><p>{t("Lade deine eigene Datei hoch oder nutze einen direkten Bildlink.")}</p></div></header>
        {toggle("show_image", "Bild am Ende anzeigen", "Das Bild erscheint einmal unter der letzten Karte.", imageReading)}
        <fieldset disabled={Boolean(busy) || imageReading || !config.show_image} className={styles.fields}>
          <label className={styles.full}><span>{t("Bildquelle")}</span><WebsiteSelect value={config.image_source || "default"} onChange={event => {
            patch({ image_source: event.target.value });
            if (event.target.value !== "upload" && imageDraft) setImageDraft(undefined);
          }}><option value="default">{t("CloudTIX-Standardbanner")}</option><option value="upload">{t("Eigene Datei")}</option><option value="url">{t("Bildlink")}</option></WebsiteSelect></label>
          {config.image_source === "upload" && <div className={styles.full}>
            <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={chooseImage} className="hidden" disabled={Boolean(busy) || imageReading} />
            <div className={styles.mediaActions}>
              <button type="button" className="cloudtix-workspace-action is-secondary" disabled={Boolean(busy) || imageReading} onClick={() => imageInput.current?.click()}>
                {imageReading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}{t("Bild oder GIF auswählen")}
              </button>
              {(imageDraft || data.image) && <button type="button" className={styles.textButton} disabled={Boolean(busy) || imageReading} onClick={() => {
                setImageDraft(null); patch({ image_source: "default", image_url: "" });
              }}><Trash2 size={14} />{t("Eigene Datei entfernen")}</button>}
            </div>
            <p className={styles.note} data-no-translate>{imageDraft?.name || data.image?.name || t("Noch keine Datei ausgewählt.")}</p>
            <p className={styles.note}>{t("PNG, JPEG, GIF oder WebP · maximal 8 MiB. Animationen bleiben erhalten.")}</p>
          </div>}
          {config.image_source === "url" && <label className={styles.full}><span>{t("Direkter Bild- oder GIF-Link")}</span><input type="url" maxLength={2048} value={config.image_url || ""} placeholder="https://…/banner.gif" onChange={event => patch({ image_url: event.target.value })} /><p className={styles.note}>{t("Der Link muss direkt auf ein öffentlich erreichbares Bild oder GIF zeigen.")}</p></label>}
        </fieldset>
        {imageDraft === null && <p className={styles.note}>{t("Die eigene Datei wird beim Speichern entfernt. Das Standardbanner wird wieder verwendet.")}</p>}
      </section>
      <section className={styles.card}>
        <header className={styles.cardHeader}><div><h2>{t("Team-Ebenen und Rollen")}</h2><p>{t("Ordne deine Rollen den Ebenen zu. Die Reihenfolge hier entspricht der Discord-Liste.")}</p></div></header>
        <div className={styles.levels}>{levels.map((level, levelIndex) => {
          const entries = groups.filter(group => group.section_key === level.id);
          return <article className={styles.level} key={level.id}>
            <header>{reorder(() => moveLevel(levelIndex, -1), () => moveLevel(levelIndex, 1), levelIndex === 0, levelIndex === levels.length - 1)}
              <strong data-no-translate><DiscordEmoji value={level.emoji} /> {level.name || t("Neue Ebene")}</strong>
              <button type="button" className={styles.delete} disabled={Boolean(busy) || levels.length < 2} title={t("Ebene entfernen")} aria-label={t("Ebene entfernen")} onClick={() => removeLevel(level.id)}><Trash2 size={16} /></button>
            </header>
            <fieldset disabled={Boolean(busy)} className={styles.fields}>
              <div><p className={styles.label}>{t("Emoji")}</p><EmojiOnly value={level.emoji} disabled={Boolean(busy)} onChange={emoji => changeLevel(level.id, { emoji })} /></div>
              <label><span>{t("Name der Ebene")}</span><input value={level.name} maxLength={80} onChange={event => changeLevel(level.id, { name: event.target.value })} /></label>
              <label className={styles.inlineCheck}><DashboardToggle checked={level.show_count} onChange={event => changeLevel(level.id, { show_count: event.target.checked })} /><span>{t("Mitgliederzahl dieser Ebene anzeigen")}</span></label>
            </fieldset>
            <div className={styles.roles}>{entries.map((group, index) => {
              const role = roleOf(group.role_id);
              return <div className={styles.role} key={group.role_id}>
                <header>{reorder(() => moveRole(group.role_id, -1), () => moveRole(group.role_id, 1), index === 0, index === entries.length - 1)}
                  <strong style={{ color: role?.colour }} data-no-translate>@{role?.name || t("Gelöschte Rolle")}</strong>
                  <button type="button" disabled={Boolean(busy)} className={styles.delete} title={t("Rolle entfernen")} aria-label={t("Rolle entfernen")} onClick={() => setGroups(old => old.filter(entry => entry.role_id !== group.role_id))}><Trash2 size={15} /></button>
                </header>
                <fieldset disabled={Boolean(busy)} className={styles.fields}>
                  <div><p className={styles.label}>{t("Emoji")}</p><EmojiOnly value={group.emoji} disabled={Boolean(busy)} onChange={emoji => changeRole(group.role_id, { emoji })} /></div>
                  <label><span>{t("Eigene Rollenüberschrift")}</span><input value={group.label} maxLength={100} placeholder={role?.name || ""} onChange={event => changeRole(group.role_id, { label: event.target.value })} /></label>
                  <label className={styles.full}><span>{t("Team-Ebene")}</span><WebsiteSelect value={group.section_key} onChange={event => changeRole(group.role_id, { section_key: event.target.value })}>{levels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</WebsiteSelect></label>
                </fieldset>
              </div>;
            })}</div>
            <div className={styles.addRole}><RolePicker guildId={guildId} value={picks[level.id] || ""} options={freeRoles} searchable disabled={Boolean(busy) || groups.length >= (data.limits.max_groups || 60)} placeholder={t("Teamrolle auswählen")} onChange={id => setPicks(old => ({ ...old, [level.id]: id || "" }))} />
              <button type="button" disabled={Boolean(busy) || !picks[level.id] || groups.length >= data.limits.max_groups} onClick={() => {
                if (used.has(picks[level.id])) return;
                setGroups(old => [...old, { role_id: picks[level.id], section_key: level.id, emoji: "", label: "" }]);
                setPicks(old => ({ ...old, [level.id]: "" }));
              }}><Plus size={16} />{t("Hinzufügen")}</button></div>
          </article>;
        })}</div>
        <button type="button" className="cloudtix-workspace-action is-secondary" disabled={Boolean(busy) || levels.length >= data.limits.max_sections} onClick={() => patch({ sections: [...levels, { id: crypto.randomUUID(), name: t("Neue Ebene"), emoji: "", show_count: true }] })}><Plus size={15} />{t("Team-Ebene hinzufügen")}</button>
        <p className={styles.note}>{t("Beim Entfernen einer Ebene werden ihre Rollen in die erste verbleibende Ebene verschoben.")}</p>
      </section>
      <section className={styles.card}>
        <h2>{t("Anzeigeoptionen")}</h2>
        {toggle("show_counts", "Mitgliederzahlen anzeigen", "Pro Ebene werden Personen eindeutig gezählt.")}
        {toggle("show_role_counts", "Anzahl zusätzlich je Rolle", "Zeigt eine weitere Zahl an jeder Rollenüberschrift.")}
        {toggle("show_empty", "Leere Rollen anzeigen", "Zeigt unter leeren Rollen: keine Mitglieder.")}
        {toggle("show_role_mentions", "Rollen anklickbar anzeigen", "Discord verwendet die tatsächlichen Rollen und ihre Farben.")}
        {toggle("show_nicknames", "Server-Nickname rechts anzeigen", "Zeigt den tatsächlichen Server-Nickname neben der Erwähnung, auch wenn beide gleich aussehen.")}
        {toggle("show_usernames", "Benutzernamen ergänzen", "Zeigt neben der Erwähnung den abweichenden Discord-Benutzernamen als Code.")}
        {toggle("deduplicate", "Personen nur einmal auflisten", "Jede Person erscheint nur unter ihrer ersten ausgewählten Rolle.")}
        {toggle("show_status", "Online-Status anzeigen", "Nur verfügbar, wenn Discord Präsenzdaten liefert.", !data.can_show_status)}
        {toggle("show_footer", "Fußzeile anzeigen", "Servername und letzter Aktualisierungszeitpunkt unter der letzten Karte.")}
        {toggle("enabled", "Automatisch aktualisieren", "Bei Rollen- und Namensänderungen sowie regelmäßig alle 15 Minuten.")}
        <fieldset disabled={Boolean(busy)} className={styles.fields}>
          <label className={styles.full}><span>{t("Mitgliederzeilen")}</span><WebsiteSelect value={config.style} onChange={event => patch({ style: event.target.value })}>{[
            ["tree", "Baumstruktur"], ["quote", "Zitat-Strich"], ["quote_dash", "Zitat mit Strich"], ["bullet", "Aufzählung"], ["plain", "Schlicht"], ["code", "Pfeil"],
          ].map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</WebsiteSelect></label>
          <div className={styles.full}><p className={styles.label}>{t("Einleitung (optional)")}</p><EmojiText value={config.intro} onChange={intro => patch({ intro })} limit={1000} rows={2} disabled={Boolean(busy)} /></div>
          <div className={styles.full}><p className={styles.label}>{t("Eigene Fußzeile (optional)")}</p><EmojiText value={config.footer} onChange={footer => patch({ footer })} limit={1000} rows={2} disabled={Boolean(busy)} /><p className={styles.note}>{t("Leer lassen für den Standard. Platzhalter: {server} und {updated}.")}</p></div>
        </fieldset>
        {data.message_count > 0 && <button type="button" className={styles.danger} disabled={Boolean(busy)} onClick={remove}><Trash2 size={15} />{t("Teamliste und Nachrichten entfernen")}</button>}
      </section>
    </div>
    <aside className={styles.previewAside}>
      <header className={styles.previewHeader}><Eye size={16} /><strong>{t("Discord-Vorschau")}</strong>{previewBusy && <Loader2 size={15} className="animate-spin" />}</header>
      <p className={styles.note}>{t("Die Vorschau wird aus deinem aktuellen Entwurf vom Bot berechnet.")}</p>
      {previewError ? <p className={styles.error} role="alert">{previewError}</p> : preview?.pages?.map((page: any, index: number) => <div key={index} data-discord-preview className={styles.discordCard} data-no-translate data-theme-fixed="dark" style={{ borderLeftColor: cssColor(config.colour, "#000000") }}>
        {page.blocks.map((block: string, blockIndex: number) => <div key={blockIndex} className={styles.block}><PreviewBlock text={block} preview={preview} roles={data.roles} /></div>)}
        {((config.show_image && config.image_source === "upload" && imageDraft && index === preview.pages.length - 1) || page.image_url) && <div className={styles.block}>
          <ImagePreview src={config.show_image && config.image_source === "upload" && imageDraft && index === preview.pages.length - 1 ? imageDraft.data_url : page.image_url} />
        </div>}
      </div>)}
      {!preview && !previewError && <Loading />}
      {preview && <p className={styles.note}>{preview.page_count} {t("Discord-Nachrichten")} · {t("Erwähnungen lösen keine Pings aus.")}</p>}
      {preview?.duplicates?.length > 0 && !config.deduplicate && <p className={styles.note}>{t("Einige Personen haben mehrere Teamrollen und erscheinen mehrfach. Die Ebenenzähler zählen sie innerhalb einer Ebene nur einmal.")}</p>}
      {invalid && <p className={styles.error}>{t("Bitte benenne alle Ebenen und entferne gelöschte Rollen.")}</p>}
    </aside></div>
    <StickySaveBar id="teamlist-save-bar" count={dirty ? 1 : 0} busy={Boolean(busy) || imageReading} shake={guard.shake} blocked={invalid ? t("Bitte die Ebenen und Rollen prüfen.") : null} onSave={() => save(false)} onDiscard={() => { const draft = JSON.parse(saved); setConfig(draft.config); setGroups(draft.groups); setImageDraft(undefined); }} />
  </div>;
}

function PreviewBlock({ text, preview, roles }: { text: string; preview: any; roles: any[] }) {
  return <>{text.split("\n").map((line, index) => {
    const className = line.startsWith("## ") ? styles.title : line.startsWith("### ") ? styles.levelTitle : line.startsWith("-# ") ? styles.footer : styles.memberLine;
    const content = line.replace(/^(?:### |## |-# )/, "");
    return <div key={index} className={className}><PreviewInline text={content} preview={preview} roles={roles} /></div>;
  })}</>;
}

function PreviewInline({ text, preview, roles }: { text: string; preview: any; roles: any[] }) {
  const t = useWebsiteText();
  const pattern = /(<a?:\w+:\d+>|<emoji:\d+>|<@&\d+>|<@!?\d+>|<t:\d+:R>|`[^`]+`|\*\*[^*]+\*\*)/g;
  return <>{text.split(pattern).filter(Boolean).map((part, index) => {
    if (/^<(?:a?:|emoji:)/.test(part)) return <DiscordEmoji key={index} value={part} />;
    if (part.startsWith("<@&")) { const id = part.slice(3, -1); const role = roles.find(item => item.id === id); return <span className={styles.mention} key={index} style={{ color: role?.colour || "#99aab5" }}>@{preview.document.roles[id] || "…"}</span>; }
    if (part.startsWith("<@")) { const id = part.replace(/\D/g, ""); return <span className={styles.mention} key={index}>@{preview.document.members[id] || "…"}</span>; }
    if (part.startsWith("<t:")) return <span key={index}>{t("gerade eben")}</span>;
    if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return <React.Fragment key={index}>{part}</React.Fragment>;
  })}</>;
}


function ImagePreview({ src }: { src: string }) {
  const t = useWebsiteText();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return <>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt={t("Teamliste: Bildvorschau")} className="mt-4 w-full rounded-lg" onError={() => setFailed(true)} onLoad={() => setFailed(false)} />
    {failed && <p className={styles.error}>{t("Das Bild konnte nicht geladen werden. Bitte Datei oder direkten Bildlink prüfen.")}</p>}
  </>;
}
