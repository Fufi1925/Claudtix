"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, CircleAlert, CircleHelp, Crown, Lock, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { EventHero, LoadFailed, Notice } from "@/components/dashboard/event-message";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { Fold } from "@/components/dashboard/server-stats/stats-parts";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import type { Copy } from "@/lib/community-events";
import { DESIGN_STEPS, editDesign, needsSetup, readDesign, type DesignData, type DesignDraft, type DesignField, type DesignStep } from "@/lib/guild-design";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { websiteLocale } from "@/lib/i18n/locale";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { BioField, EffectField, FontField, LogoField, NameField, PictureField, type DesignProps } from "./design-fields";
import { DesignSetup, pictureWords } from "./design-setup";
import { DesignStage, type Look } from "./design-stage";

const SMALL = 8 * 1024 * 1024, CHUNK = 3 * 1024 * 1024;
/** Large pictures travel in parts, the host refuses one big request. */
async function upload(guildId: string, field: "avatar" | "banner", image: string) {
  const encoded = image.slice(image.indexOf(",") + 1), type = image.slice(5, image.indexOf(";"));
  const size = encoded.length / 4 * 3 - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0), upload_id = crypto.randomUUID();
  for (let offset = 0, index = 0; offset < encoded.length; offset += CHUNK, index++) await api.designImageChunk(guildId, { upload_id, field, type, size, index, chunk: encoded.slice(offset, offset + CHUNK) });
  return { upload_id };
}

const fieldName = (field: DesignField, t: Copy) => ({ nickname: t("Name", "Name"), name_style: t("Schrift und Effekt", "Font and effect"), avatar: t("Profilbild", "Profile picture"), banner: "Banner", bio: t("Über mich", "About me") })[field];

export function DesignWorkspace({ guildId }: { guildId: string }) {
  const { language } = useLanguage(), calm = useCalmMotion(), confirm = useDashboardConfirmation();
  const t = useCallback<Copy>((de, en) => language === "en" ? en : de, [language]);
  const [data, setData] = useState<DesignData | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<DesignDraft>({});
  const [busy, setBusy] = useState<"save" | "check" | "reset" | null>(null);
  const [step, setStep] = useState<DesignStep | null>(null);
  const [back, setBack] = useState(false);
  const [left, setLeft] = useState(false);
  const [mark, setMark] = useState<"proud" | "failed" | null>(null);
  const acting = useRef(false);

  const load = useCallback(async () => { try { setData(readDesign(await api.design(guildId))); setFailed(false); } catch { setFailed(true); } }, [guildId]);
  useEffect(() => { void load(); }, [load]);
  const dirty = Object.keys(draft).length, allowed = Boolean(data?.premium && data.mayEdit);
  // Once started, the guided start stays open: the first saved answer already counts as a design.
  const guided = Boolean(data?.setup && allowed && !left && (step !== null || needsSetup(data.setup)));
  const guard = useSaveGuard(dirty, guided ? "ct-look-setup-title" : "design-save-bar");
  const differs = data ? (Object.keys(data.sync) as DesignField[]).filter((field) => data.sync[field] === "differs") : [];
  const mood: CloudyMood = !data ? failed ? "worried" : "curious" : mark === "failed" ? "worried" : !allowed ? "calm" : mark === "proud" ? "happy" : differs.length ? "worried" : guided || dirty ? "curious" : "calm";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const title = t("Bot-Design", "Bot design");
  if (!data) return failed ? <LoadFailed name={title} onRetry={() => void load()} t={t} />
    : <div className="ct-event ct-look" data-calm={calm || undefined}><div className="ct-overview-card ct-stats-loading" role="status"><span className="sr-only">{t("Wird geladen …", "Loading…")}</span><i /><i /><i /></div></div>;

  const act = async (kind: "save" | "check" | "reset", work: () => Promise<any>, done: string | null) => {
    if (acting.current) return false;
    acting.current = true; setBusy(kind);
    try {
      const answer = await work(), warning = answer?.warning;
      setData(readDesign(answer)); setFailed(false);
      if (warning) { toast.warning(t(String(warning.de), String(warning.en))); setMark("failed"); return "partly"; }
      if (done) { toast.success(done); setMark("proud"); }
      return true;
    } catch (error: any) {
      setMark("failed");
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
      return false;
    } finally { acting.current = false; setBusy(null); }
  };
  const send = async (change: DesignDraft) => {
    const body: Record<string, unknown> = {};
    if (change.nickname !== undefined) body.nickname = change.nickname;
    if (change.bio !== undefined) body.bio = change.bio;
    if (change.style !== undefined) body.name_style = change.style;
    if (change.logo !== undefined) body.logo_id = change.logo;
    for (const field of ["avatar", "banner"] as const) if (change[field] !== undefined)
      body[field] = change[field] && data.limits.imageBytes > SMALL ? await upload(guildId, field, change[field]!) : change[field];
    return api.designSave(guildId, body);
  };
  const save = async () => {
    if (!dirty) return true;
    const result = await act("save", () => send(draft), t("Discord zeigt jetzt dein Design.", "Discord now shows your design."));
    // When Discord only refused the style, that part stays in the editor.
    if (result) setDraft(result === "partly" ? { ...(draft.style !== undefined ? { style: draft.style } : {}) } : {});
    return result === true;
  };
  const set = (patch: DesignDraft) => { setMark(null); setDraft((old) => editDesign(old, data, patch)); };
  const progress = async (body: { step?: DesignStep; done?: boolean }) => { await api.saveDesignSetup(guildId, body).catch(() => undefined); };
  const active = step ?? data.setup?.step ?? "name";
  const proceed = async () => {
    const next = DESIGN_STEPS[DESIGN_STEPS.indexOf(active) + 1];
    setStep(active);
    if (!await save()) return;
    await progress(next ? { step: next } : { done: true });
    if (next) { setBack(false); setStep(next); } else { setLeft(true); setMark("proud"); }
  };
  const reset = async (field: DesignField) => {
    if (!await confirm({ title: { de: `${fieldName(field, t)} zurücksetzen?`, en: `Reset ${fieldName(field, t).toLowerCase()}?` }, confirmLabel: { de: "Zurücksetzen", en: "Reset" }, destructive: true,
      message: { de: "Auf diesem Server gilt dafür wieder das normale Aussehen des Bots. Alles andere bleibt.", en: "This server shows the bot’s normal look for it again. Everything else stays." } })) return;
    const patch: DesignDraft = field === "name_style" ? { style: null } : field === "nickname" || field === "bio" ? { [field]: "" } : { [field]: null };
    if (await act("reset", () => send(patch), t("Zurückgesetzt.", "Reset."))) setDraft((old) => { const next: Record<string, unknown> = { ...old }; for (const key of Object.keys(patch)) delete next[key]; if (field === "avatar") delete next.logo; return next; });
  };
  const resetAll = async () => {
    if (!await confirm({ title: { de: "Ganzes Design zurücksetzen?", en: "Reset the whole design?" }, confirmLabel: { de: "Zurücksetzen", en: "Reset" }, destructive: true,
      message: { de: "Name, Schrift, Bilder und Text verschwinden von diesem Server. Der Bot sieht dann aus wie überall.", en: "Name, font, pictures and text disappear from this server. The bot then looks as it does everywhere." } })) return;
    if (await act("reset", () => api.designReset(guildId), t("Der Bot sieht wieder aus wie überall.", "The bot looks as it does everywhere again."))) setDraft({});
  };

  const name = (draft.nickname ?? data.nickname).trim() || data.live.name, style = draft.style !== undefined ? draft.style : data.styles?.value ?? null;
  const look: Look = { name, style, bio: draft.bio ?? data.bio, banner: draft.banner !== undefined ? draft.banner : data.live.banner,
    avatar: draft.logo ? data.logos.find((logo) => logo.id === draft.logo)?.url ?? null : draft.avatar !== undefined ? draft.avatar ?? data.live.globalAvatar : data.live.avatar };
  const working = busy !== null, fields: DesignProps = { data, draft, name, style, busy: working, t, set };
  const time = data.checkedAt ? new Date(data.checkedAt * 1000).toLocaleTimeString(websiteLocale(), { hour: "2-digit", minute: "2-digit" }) : null;
  const sentence = !data.premium ? t("Gib dem Bot einen eigenen Namen und ein eigenes Gesicht, nur auf deinem Server.", "Give the bot its own name and face, only on your server.")
    : !data.mayEdit ? t("So sieht der Bot auf diesem Server aus. Ändern kann es nur der Inhaber.", "This is how the bot looks on this server. Only the owner can change it.")
      : guided ? t("Name, Bild, ein kurzer Text. Jeder Schritt ist freiwillig.", "Name, picture, a short text. Every step is optional.")
        : data.own.size ? t(`Eigenes Design: ${[...data.own].map((field) => fieldName(field, t)).join(", ")}.`, `Your own design: ${[...data.own].map((field) => fieldName(field, t).toLowerCase()).join(", ")}.`) : t("Der Bot sieht hier aus wie überall.", "The bot looks the same here as everywhere.");
  const bubble = mark === "failed" ? t("Discord wollte nicht. Dein Entwurf ist noch da.", "Discord refused. Your draft is still here.")
    : !allowed ? null : mark === "proud" ? t("Steht mir gut, oder?", "Suits me, doesn’t it?")
      : guided ? { name: t("Darf ich anders heißen?", "May I have a new name?"), images: t("Zeig mir dein schönstes Bild.", "Show me your best picture."), bio: t("Ein Satz genügt.", "One sentence is enough.") }[active]
        : differs.length ? t("In Discord sieht es anders aus.", "It looks different in Discord.") : dirty ? t("Probier ruhig. Erst Speichern zählt.", "Go ahead and try. Only saving counts.") : null;
  const unknown = Object.values(data.sync).includes("unknown");

  return <div className="cloudtix-workspace-server-overview ct-event ct-look" data-calm={calm || undefined} data-no-translate>
    <EventHero name={title} showName={!isMonochromeGuild(guildId)} sentence={sentence} bubble={bubble} t={t} actions={!data.premium ? <Link className="ct-hero-button" href={`/dashboard/guild/${guildId}/premium`}><Crown size={18} aria-hidden="true" />{t("Mit Premium gestalten", "Design with Premium")}</Link>
      : !guided && data.checkedAt !== null && <>
        <p className="ct-prefs-sync" role="status" data-state={differs.length ? "warn" : unknown ? "unknown" : "ok"} key={data.checkedAt}>{differs.length ? <CircleAlert size={20} aria-hidden="true" /> : unknown ? <CircleHelp size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
          {differs.length ? t("Weicht von Discord ab", "Differs from Discord") : unknown ? t("Schrift gerade nicht prüfbar", "Font cannot be checked right now") : t(`Mit Discord abgeglichen, ${time}`, `In sync with Discord, ${time}`)}</p>
        <button type="button" className="ct-hero-button is-quiet" disabled={working} onClick={() => void act("check", () => api.design(guildId), null)}><RefreshCw size={18} className={busy === "check" ? "animate-spin" : undefined} aria-hidden="true" />{t("Erneut prüfen", "Check again")}</button></>} />
    {allowed && !data.styles && <Notice>{t("Die Schriften von Discord erscheinen nach dem nächsten Update des Bots. Name, Bilder und Text funktionieren schon.", "Discord’s fonts appear after the next bot update. Name, pictures and text already work.")}</Notice>}
    {allowed && differs.length > 0 && !guided && <ul className="ct-hp-issues" role="status">{differs.map((field) => <li key={field} data-level="warning"><CircleAlert size={20} aria-hidden="true" />
      <p>{t(`${fieldName(field, t)}: In Discord steht etwas anderes als hier gespeichert. Jemand hat es dort geändert.`, `${fieldName(field, t)}: Discord shows something else than what is saved here. Somebody changed it there.`)}</p>
      {field === "name_style" && <button type="button" disabled={working} onClick={() => void act("save", () => send({ style: data.styles?.value ?? null }), t("Wieder übernommen.", "Applied again."))}>{t("Wieder übernehmen", "Apply again")}</button>}</li>)}</ul>}
    {allowed && !guided && data.styles?.suggested && <p className="ct-look-offer"><span>{data.unicodeName ? t("Dein Name besteht noch aus Sonderzeichen, die wie eine Schrift aussehen. Jetzt gibt es die echten Schriften von Discord.", "Your name still uses special characters that look like a font. Discord’s real fonts are available now.") : t("Deine frühere Schrift war nur eine Vorschau. Jetzt kann Discord sie wirklich zeigen.", "Your former font was only a preview. Discord can really show it now.")}</span>
      <button type="button" className="ct-hero-button is-quiet" disabled={working} onClick={() => set({ style: data.styles!.suggested })}>{t("Ausprobieren", "Try it")}</button></p>}

    <div className="ct-look-layout" data-view={!allowed || undefined}>
      <aside><DesignStage look={look} guildName={data.guildName} globalName={data.live.name} globalAvatar={data.live.globalAvatar} t={t} /></aside>
      {!allowed ? <section className="ct-overview-card ct-look-locked">{data.premium ? <Lock size={24} aria-hidden="true" /> : <Crown size={24} aria-hidden="true" />}
        <h2>{data.premium ? t("Nur für den Inhaber", "Owner only") : t("Teil von Server-Premium", "Part of server Premium")}</h2>
        <p>{data.premium ? t("Das Aussehen des Bots betrifft alle auf dem Server. Deshalb legt es der Inhaber fest.", "The bot’s look affects everyone on the server. That is why the owner decides.") : t("Eigener Name, zwölf Schriften von Discord, Profilbild, Banner und ein Text im Profil.", "Your own name, twelve Discord fonts, profile picture, banner and a profile text.")}</p>
        {data.premium && <Link href={`/dashboard/guild/${guildId}/settings`}>{t("Farbe der Nachrichten ändern", "Change the message colour")}<ArrowRight size={17} aria-hidden="true" /></Link>}</section>
        : <div className="ct-overview-card ct-look-main">{guided ? <DesignSetup {...fields} step={active} back={back} saving={busy === "save"} onNext={() => void proceed()} onBack={() => { setBack(true); setStep(DESIGN_STEPS[DESIGN_STEPS.indexOf(active) - 1]); }} onSkip={() => { setDraft({}); setLeft(true); void progress({ done: true }); }} />
          : <><NameField {...fields} /><FontField {...fields} /><EffectField {...fields} /><PictureField {...fields} kind="avatar" {...pictureWords("avatar", t)} /><LogoField {...fields} /><PictureField {...fields} kind="banner" {...pictureWords("banner", t)} /><BioField {...fields} /></>}</div>}
    </div>

    {allowed && !guided && <Fold title={t("Erweiterte Einstellungen", "Advanced settings")} text={t("Einzelne Bereiche zurücksetzen, Farbe der Nachrichten, eigener Bot", "Reset single parts, message colour, your own bot")}>
      <section className="ct-prefs-group"><h2>{t("Zurücksetzen", "Reset")}</h2><div>{(["nickname", "name_style", "avatar", "banner", "bio"] as DesignField[]).filter((field) => field !== "name_style" || data.styles).map((field) => <div key={field} className="ct-settings-row"><div><b>{fieldName(field, t)}</b><p>{data.own.has(field) ? data.sync[field] === "differs" ? t("In Discord geändert", "Changed in Discord") : t("Eigenes Design", "Your own design") : t("Wie überall", "As everywhere")}</p></div>
        <button type="button" className="ct-hp-text-button" disabled={working || !data.own.has(field)} aria-label={t(`${fieldName(field, t)} zurücksetzen`, `Reset ${fieldName(field, t).toLowerCase()}`)} onClick={() => void reset(field)}><RotateCcw size={17} aria-hidden="true" />{t("Zurücksetzen", "Reset")}</button></div>)}</div></section>
      <section className="ct-prefs-group"><h2>{t("Verwandtes", "Related")}</h2><div>
        <Link className="ct-settings-row ct-look-link" href={`/dashboard/guild/${guildId}/settings`}><div><b>{t("Farbe der Nachrichten", "Message colour")}</b><p>{t("Steht in den Einstellungen und braucht kein Premium.", "It is in the settings and needs no Premium.")}</p></div><ArrowRight size={19} aria-hidden="true" /></Link>
        <Link className="ct-settings-row ct-look-link" href={`/dashboard/guild/${guildId}/custom-bot`}><div><b>{t("Eigener Bot", "Your own bot")}</b><p>{t("Für einen Namen, der auch außerhalb dieses Servers gilt.", "For a name that applies beyond this server.")}</p></div><ArrowRight size={19} aria-hidden="true" /></Link></div></section>
      <button type="button" className="ct-hp-text-button" disabled={working || !data.own.size} onClick={() => void resetAll()}><RotateCcw size={17} aria-hidden="true" />{t("Ganzes Design zurücksetzen", "Reset the whole design")}</button>
    </Fold>}
    {allowed && !guided && <StickySaveBar id="design-save-bar" count={dirty} busy={busy === "save"} shake={guard.shake} headerAction={false} onDiscard={() => { setDraft({}); setMark(null); }} onSave={() => void save()} />}
  </div>;
}
