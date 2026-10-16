"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bot, Check, CircleAlert, ExternalLink, Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { CustomBotStatus } from "@/lib/custom-bot";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const card = "rounded-2xl border border-[var(--card-border)] bg-[color-mix(in_srgb,var(--card)_65%,transparent)] p-5 sm:p-7";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] px-4 py-2.5 text-sm font-medium transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40";
const primary = `${button} bg-primary text-white hover:opacity-90`;
const field = "min-h-12 w-full min-w-0 rounded-xl border border-[var(--card-border)] bg-black/10 px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40";
const portal = "https://discord.com/developers/applications";
const validId = (value: string) => /^[1-9][0-9]{16,19}$/.test(value);

export function CustomBotPanel({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const [data, setData] = useState<CustomBotStatus | null>(null);
  const [step, setStep] = useState(0);
  const [applicationId, setApplicationId] = useState("");
  const [prepared, setPrepared] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [opening, setOpening] = useState(false);
  const initialized = useRef(false);
  const mutation = useRef(false);
  const readInFlight = useRef(false);
  const hadToken = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(true);

  const accept = useCallback((value: CustomBotStatus) => {
    setData(value);
    setError("");
    if (value.has_token) {
      hadToken.current = true;
      setToken("");
      setStep(previous => previous < 3 ? (value.status === "active" && value.custom_active ? 4 : 3) : previous);
    } else if (hadToken.current) {
      hadToken.current = false;
      setStep(0);
      setPrepared(false);
      setConfirmRemove(false);
    }
    if (!initialized.current) {
      initialized.current = true;
      if (value.has_token) {
        setApplicationId(value.application_id || "");
        setPrepared(true);
        setStep(value.status === "active" && value.custom_active ? 4 : 3);
      }
    }
  }, []);

  const load = useCallback(async () => {
    if (mutation.current || readInFlight.current) return;
    readInFlight.current = true;
    const current = ++generation.current;
    setRefreshing(true);
    try {
      const value = await api.getCustomBot(guildId);
      if (mounted.current && current === generation.current) accept(value);
    } catch (err) {
      if (mounted.current && current === generation.current) setError(err instanceof Error ? err.message : "Custom Bot could not be loaded.");
    } finally {
      readInFlight.current = false;
      if (mounted.current && current === generation.current) setRefreshing(false);
    }
  }, [guildId, accept]);

  useEffect(() => {
    mounted.current = true;
    void load();
    // Polling does not invent installation progress. Each milestone is saved
    // by the hosting process when it actually reaches that stage.
    const timer = window.setInterval(() => { void load(); }, data?.has_token && data.status !== "active" ? 3000 : 10000);
    return () => { mounted.current = false; generation.current++; window.clearInterval(timer); };
  }, [load, data?.has_token, data?.status]);

  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mutation.current || !validId(applicationId) || !data?.hosting_configured) return;
    mutation.current = true;
    generation.current++;
    setRefreshing(false);
    setBusy(true);
    setActionError("");
    setStep(3);
    const credential = token.trim();
    setToken(""); // Submitted tokens never persist in storage or the form.
    try {
      const value = await api.connectCustomBot(guildId, credential, applicationId);
      if (mounted.current) accept(value);
    } catch (err) {
      // A lost HTTP response can follow a successful save. Read the actual
      // server state before offering another token submission.
      try {
        const latest = await api.getCustomBot(guildId);
        if (!mounted.current) return;
        accept(latest);
        if (latest.has_token) return;
      } catch { /* Keep the original safe API error visible. */ }
      if (mounted.current) {
        setActionError(err instanceof Error ? err.message : t("Verbindung fehlgeschlagen. Bitte erneut versuchen.", "Connection failed. Please try again."));
        setStep(2);
      }
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const remove = async () => {
    if (mutation.current) return;
    mutation.current = true;
    generation.current++;
    setRefreshing(false);
    setBusy(true);
    setActionError("");
    try {
      const value = await api.removeCustomBot(guildId);
      if (!mounted.current) return;
      accept(value);
      setConfirmRemove(false);
      setToken("");
      setPrepared(false);
      setStep(0);
    } catch (err) {
      if (mounted.current) setActionError(err instanceof Error ? err.message : t("Entfernen fehlgeschlagen.", "Removal failed."));
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const ready = data?.status === "active" && data.custom_active === true;
  const titles = [t("Anwendung", "Application"), t("Verbinden", "Connect"), t("Bot-Token", "Bot token"), t("Installation", "Installation"), t("Fertig", "Ready")];
  const invite = validId(applicationId) ? `https://discord.com/oauth2/authorize?client_id=${applicationId}&permissions=8&scope=bot%20applications.commands&guild_id=${guildId}&disable_guild_select=true` : null;
  const source = data?.hosting_key_source || "CUSTOM_BOT_ENCRYPTION_KEY";
  const configurationError = data?.hosting_error === "encryption_key_too_short"
    ? t(`${source} ist gesetzt, aber zu kurz. Erforderlich sind mindestens 32 zufällige Zeichen. Ändere den Wert im Railway-Hauptbot-Service und deploye diesen Service neu.`, `${source} is set, but too short. Use at least 32 random characters. Update the value in the Railway main bot service and redeploy that service.`)
    : data?.hosting_error === "api_key_missing"
      ? t("Im Hauptbot-Service fehlt DASHBOARD_API_KEY. Setze die Variable in diesem Railway-Service und deploye ihn neu.", "DASHBOARD_API_KEY is missing from the main bot service. Set the variable in that Railway service and redeploy it.")
      : t("Der Hauptbot erkennt keinen gültigen Verschlüsselungsschlüssel. Setze CUSTOM_BOT_ENCRYPTION_KEY mit mindestens 32 zufälligen Zeichen im Railway-Hauptbot-Service und deploye ihn neu. Eine Variable nur im Dashboard-Service reicht nicht aus.", "The main bot cannot find a valid encryption key. Set CUSTOM_BOT_ENCRYPTION_KEY to at least 32 random characters in the Railway main bot service and redeploy it. A variable set only in the dashboard service is not enough.");
  let report: { moved?: number; failed?: number } = {};
  try { report = JSON.parse(data?.panel_report || "{}"); } catch { /* Older reports may be absent. */ }

  if (!data) return <section className={card} data-no-translate>{error ? <div className="space-y-3"><p role="alert">{error}</p><button className={button} disabled={refreshing} onClick={load}>{t("Erneut versuchen", "Retry")}</button></div> : <p className="flex items-center gap-2" role="status"><Loader2 size={18} className="animate-spin motion-reduce:animate-none" />{t("Freigabe wird geprüft …", "Checking your access …")}</p>}</section>;
  if (!data.allowed) return <section className={`${card} space-y-3`} data-no-translate><ShieldCheck size={24} /><h2 className="text-lg font-semibold">Custom Bot</h2><p className="text-sm text-slate-400">{t("Ein Administrator muss dein Discord-Konto und diesen Server gemeinsam freischalten.", "An administrator must whitelist your Discord account together with this server.")}</p></section>;

  return <div className="mx-auto max-w-4xl space-y-5" data-no-translate>
    <header className="flex items-start justify-between gap-4">
      <div><p className="mb-2 text-xs font-medium uppercase tracking-widest text-slate-500">CloudTIX Hosting</p><h2 className="flex items-center gap-3 text-2xl font-semibold"><Bot size={25} />Custom Bot</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">{t("Dein Bot. Deine Community. In fünf Schritten verbunden – mit deinen bisherigen Server-Einstellungen.", "Your bot. Your community. Connect in five steps, keeping your existing server settings.")}</p></div>
      <button type="button" className={button} onClick={load} disabled={refreshing || busy} aria-label={t("Status aktualisieren", "Refresh status")}><RefreshCw size={16} className={refreshing ? "animate-spin motion-reduce:animate-none" : ""} /></button>
    </header>

    {data.hosting_configured && <p className="flex items-center gap-2 text-xs text-slate-400"><ShieldCheck size={15} className="text-emerald-300" />{t("Verschlüsselungsschlüssel erkannt", "Encryption key detected")}</p>}

    {error && <p role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">{error}</p>}
    {!data.hosting_configured && <aside className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4" role="alert"><h3 className="flex items-center gap-2 text-sm font-medium"><CircleAlert size={17} />{t("Hosting-Konfiguration prüfen", "Check hosting configuration")}</h3><p className="break-words text-sm leading-6 text-slate-400">{configurationError}</p><p className="text-xs text-slate-500">{t("Die Anleitung kannst du bereits durchgehen. Nach dem Deploy oben den Status aktualisieren. Bestehende Schlüssel für gespeicherte Tokens nicht austauschen.", "You can already follow the guide. Refresh the status above after redeploying. Keep existing encryption keys for saved tokens unchanged.")}</p></aside>}

    <nav aria-label={t("Einrichtungsschritte", "Setup steps")}>
      <ol className="grid grid-cols-5 gap-1 sm:gap-3">
        {titles.map((title, index) => {
          const done = index < step || (index === 4 && ready);
          return <li key={title}><button type="button" disabled={busy || !!data.has_token || index > step} onClick={() => setStep(index)} aria-current={index === step ? "step" : undefined} className={`flex w-full flex-col items-center gap-2 rounded-xl px-1 py-3 text-center text-[10px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default sm:text-xs ${index === step ? "bg-white/5" : ""}`}><span className={`grid h-8 w-8 place-items-center rounded-full border text-xs ${done ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : index === step ? "border-primary/50 bg-primary/10" : "border-[var(--card-border)] text-slate-500"}`}>{done ? <Check size={15} /> : index + 1}</span><span className={index === step ? "font-semibold" : "text-slate-500"}>{title}</span></button></li>;
        })}
      </ol>
    </nav>

    <section className={`${card} space-y-6`} aria-labelledby="custom-setup-heading" aria-busy={busy}>
      <div><p className="text-xs text-slate-500">{t("Schritt", "Step")} {step + 1} / 5</p><h3 id="custom-setup-heading" className="mt-2 text-xl font-semibold">{[
        t("Erstelle deine Discord-Anwendung", "Create your Discord application"),
        t("Verbinde sie mit deinem Server", "Connect it to your server"),
        t("Füge deinen Bot-Token hinzu", "Add your bot token"),
        t("Dein Bot wird eingerichtet", "Setting up your bot"),
        ready ? t("Dein Custom Bot ist bereit", "Your custom bot is ready") : t("Verbindung wird wiederhergestellt", "Reconnecting your bot"),
      ][step]}</h3></div>

      {step === 0 && <div className="space-y-5">
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-400"><li>{t("Öffne das Discord Developer Portal und melde dich mit deinem Discord-Konto an.", "Open the Discord Developer Portal and sign in with your Discord account.")}</li><li>{t("Wähle „New Application“, vergib einen Namen und erstelle die Anwendung. Name und Profilbild deines Bots kannst du dort selbst gestalten.", "Choose “New Application”, enter a name and create the application. Customize your bot’s name and avatar there.")}</li><li>{t("Unter „General Information“ findest du die „Application ID“. Kopiere sie für den nächsten Schritt.", "Find “Application ID” under “General Information”. Copy it for the next step.")}</li></ol>
        <a className={button} href={portal} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t("Developer Portal öffnen", "Open Developer Portal")}</a>
      </div>}

      {step === 1 && <div className="space-y-5">
        <div className="space-y-2"><label htmlFor="custom-bot-app" className="text-sm font-medium">Application ID</label><input id="custom-bot-app" value={applicationId} onChange={event => { setApplicationId(event.target.value.trim()); setPrepared(false); }} inputMode="numeric" maxLength={20} className={field} placeholder="123456789012345678" aria-describedby="custom-app-hint" /><p id="custom-app-hint" className="text-xs text-slate-500">{t("Developer Portal → deine Anwendung → General Information → Application ID.", "Developer Portal → your application → General Information → Application ID.")}</p></div>
        <div className="space-y-3 rounded-xl border border-[var(--card-border)] p-4"><h4 className="text-sm font-medium">{t("Kurz in Discord vorbereiten", "Prepare your bot in Discord")}</h4><p className="text-sm leading-6 text-slate-400">{t("Aktiviere unter „Bot → Privileged Gateway Intents“: Presence Intent, Server Members Intent und Message Content Intent. Lade den Bot anschließend ein und setze seine Rolle über die Rollen, die er verwalten soll.", "Under “Bot → Privileged Gateway Intents”, enable Presence Intent, Server Members Intent and Message Content Intent. Then invite the bot and place its role above the roles it should manage.")}</p>{invite ? <a href={invite} target="_blank" rel="noopener noreferrer" className={button}><ExternalLink size={16} />{t("Bot auf diesen Server einladen", "Invite bot to this server")}</a> : <p className="text-xs text-slate-500">{t("Gib zuerst eine gültige Application ID ein, um den Einladungslink zu erstellen.", "Enter a valid Application ID to create the invite link.")}</p>}</div>
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={prepared} onChange={event => setPrepared(event.target.checked)} /><span>{t("Der Bot ist eingeladen und die drei Intents sind aktiviert.", "The bot is invited and all three intents are enabled.")}</span></label>
      </div>}

      {step === 2 && <form id="custom-bot-credential" className="space-y-5" onSubmit={connect}>
        <p className="text-sm leading-6 text-slate-400">{t("Öffne im Developer Portal deine Anwendung → Bot → Reset Token. Kopiere den Bot-Token und füge ihn hier ein. CloudTIX prüft, ob er zur Application ID und zu diesem Server gehört.", "Open your application in the Developer Portal → Bot → Reset Token. Copy the bot token and paste it here. CloudTIX checks that it matches the Application ID and this server.")}</p>
        <p className="break-all text-xs text-slate-500">Application ID: {applicationId}</p>
        <div className="space-y-2"><label htmlFor="custom-bot-token" className="text-sm font-medium">{t("Bot-Token", "Bot token")}</label><input id="custom-bot-token" type="password" autoComplete="new-password" spellCheck={false} autoCapitalize="none" value={token} onChange={event => setToken(event.target.value)} className={field} minLength={30} maxLength={256} required disabled={busy || !data.hosting_configured} /><p className="text-xs leading-5 text-slate-500">{t("Ohne „Bot “ davor eingeben. Dein Token wird verschlüsselt gespeichert, nach dem Absenden aus dem Feld gelöscht und nie wieder angezeigt.", "Enter it without the “Bot ” prefix. Your token is stored encrypted, cleared from the field after submission and never displayed again.")}</p></div>
      </form>}

      {(step === 3 || (step === 4 && !ready)) && <div className="space-y-5">
        <p className="text-sm leading-6 text-slate-400">{t("Hier siehst du den echten Installationsfortschritt. Der erste Emoji-Abgleich kann einige Minuten dauern. Du kannst diese Seite schließen und später zurückkehren.", "This shows the actual installation progress. The first emoji sync can take a few minutes. You can close this page and return later.")}</p>
        <ol className="space-y-1" aria-live="polite" aria-label={t("Installationsfortschritt", "Installation progress")}>
          {[
            t("Token, Application ID und Serverrechte prüfen", "Check token, Application ID and server permissions"),
            t("Bot starten und Custom Emojis abgleichen", "Start bot and sync custom emojis"),
            t("Server-Einstellungen und Bedienpanels übernehmen", "Apply server settings and transfer interactive panels"),
            t("Funktionen laden und mit Discord verbinden", "Load features and connect to Discord"),
            t("Betriebsbereitschaft bestätigen", "Confirm bot is ready"),
          ].map((label, index) => {
            const stage = data.installation_stage || 0;
            const complete = ready || (index < stage - 1 && !(data.status === "error" && index === 4));
            const current = !ready && index === Math.max(0, stage - 1);
            return <li key={label} className="flex items-center gap-3 rounded-xl py-3 text-sm"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${complete ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-[var(--card-border)] text-slate-500"}`}>{complete ? <Check size={15} /> : current && data.status === "error" ? <CircleAlert size={15} className="text-amber-300" /> : current ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span><span className={complete || current ? "" : "text-slate-500"}>{label}</span></li>;
          })}
        </ol>
        {!ready && data.status !== "error" && <p className="text-xs leading-5 text-slate-500">{t("Bei Discord-Limits werden noch fehlende Emojis im Hintergrund erneut abgeglichen.", "If Discord limits uploads, missing emojis are retried in the background.")}</p>}
        {data.status === "error" && <div role="alert" className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6"><p className="font-medium">{t("Die Installation konnte nicht abgeschlossen werden. Der Hauptbot übernimmt.", "Setup could not be completed. The main bot takes over.")}</p><p className="text-slate-400">{t("Prüfe den Token, alle drei Intents und die Bot-Rolle im Developer Portal. Ein neuer Startversuch erfolgt nach mindestens fünf Minuten automatisch. Zum Ersetzen des Tokens entferne ihn unten und beginne erneut.", "Check the token, all three intents and the bot role in the Developer Portal. Another start is attempted automatically after at least five minutes. To replace the token, remove it below and start again.")}</p></div>}
      </div>}

      {step === 4 && ready && <div className="space-y-5">
        <div className="flex items-center gap-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-emerald-300"><Check size={24} /></span><div className="min-w-0"><p className="break-words font-medium">{data.bot_name || "Custom Bot"}</p><p className="text-sm text-slate-400">{t("Verbunden und betriebsbereit", "Connected and ready")}</p></div></div>
        <p className="text-sm leading-6 text-slate-400">{t("Deine Server-Einstellungen bleiben erhalten. Mit „Einrichtung beginnen“ öffnest du das frisch geladene Dashboard und kannst die Funktionen wie gewohnt einstellen. Nach Deploys startet dein Bot automatisch wieder.", "Your server settings are retained. Choose “Start configuring” to open a freshly loaded dashboard and configure features as usual. Your bot restarts automatically after deploys.")}</p>
      </div>}

      {report.moved !== undefined && data.has_token && step >= 3 && <p className="text-xs leading-5 text-slate-500">{t("Bedienpanels übertragen", "Interactive panels moved")}: {report.moved} · {t("Erneut zu prüfen", "Needs attention")}: {report.failed || 0}{!!report.failed && <span className="block">{t("Prüfe die Kanalrechte und sende betroffene Panels bei Bedarf in ihrem Dashboard-Tab erneut.", "Check channel permissions and resend affected panels from their dashboard tab if needed.")}</span>}</p>}
      {actionError && <p role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6 text-amber-200">{actionError}</p>}

      <footer className="flex flex-col-reverse gap-3 border-t border-[var(--card-border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 && step < 3 && !data.has_token ? <button className={button} onClick={() => { setActionError(""); setStep(step - 1); }} disabled={busy}><ArrowLeft size={16} />{t("Zurück", "Back")}</button> : <span />}
        {step < 2 && <button className={primary} onClick={() => setStep(step + 1)} disabled={step === 1 && (!validId(applicationId) || !prepared)}>{t("Weiter", "Continue")}<ArrowRight size={16} /></button>}
        {step === 2 && <button className={primary} type="submit" form="custom-bot-credential" disabled={busy || !data.hosting_configured || !validId(applicationId) || token.trim().length < 30}>{t("Weiter · Bot installieren", "Continue · Install bot")}<ArrowRight size={16} /></button>}
        {step === 3 && <button className={primary} disabled={!ready || busy || !!error} onClick={() => setStep(4)}>{!ready && data.status !== "error" && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" />}{ready ? t("Weiter", "Continue") : data.status === "error" ? t("Wartet auf Neustart", "Waiting to restart") : t("Installation läuft …", "Installing …")}<ArrowRight size={16} /></button>}
        {step === 4 && <button className={primary} disabled={!ready || opening || !!error} onClick={() => { setOpening(true); window.location.assign(`/dashboard/guild/${guildId}`); }}>{opening ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" /> : <ArrowRight size={16} />}{t("Einrichtung beginnen", "Start configuring")}</button>}
      </footer>
    </section>

    <p className="px-1 text-xs leading-6 text-slate-500">{t("Der Hauptbot bleibt auf deinem Server und übernimmt beim Entfernen des Tokens oder einem Ausfall. Discord-Anmeldung und User Pull bleiben bei der zentralen CloudTIX-Anwendung.", "The main bot stays in your server and takes over if you remove the token or the hosted bot becomes unavailable. Discord sign-in and User Pull remain with the central CloudTIX application.")}</p>
    {data.has_token && <section className="space-y-3 rounded-xl border border-[var(--card-border)] p-4">
      {confirmRemove ? <><p className="text-sm leading-6">{t("Token dauerhaft entfernen und zum Hauptbot wechseln? Deine Server-Einstellungen bleiben erhalten.", "Permanently remove this token and switch to the main bot? Your server settings are retained.")}</p><div className="flex flex-wrap gap-2"><button className={button} onClick={remove} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" /> : <Trash2 size={16} />}{t("Token entfernen", "Remove token")}</button><button className={button} onClick={() => setConfirmRemove(false)} disabled={busy}>{t("Abbrechen", "Cancel")}</button></div></> : <button className={`${button} text-slate-400`} onClick={() => setConfirmRemove(true)} disabled={busy}><Trash2 size={16} />{t("Token entfernen & Hauptbot nutzen", "Remove token & use main bot")}</button>}
    </section>}
  </div>;
}
