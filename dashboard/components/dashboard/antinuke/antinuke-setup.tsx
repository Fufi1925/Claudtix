"use client";

import { useState } from "react";
import { ArrowLeft, DoorOpen, Eye, Gavel, Loader2, ShieldCheck, ShieldHalf, ShieldPlus, UserMinus } from "lucide-react";
import { Setting } from "@/components/dashboard/event-message";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { OptionCards, Readiness } from "@/components/dashboard/protection-parts";
import { SetupSteps, StepPane } from "@/components/dashboard/setup-steps";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import type { Copy } from "@/lib/community-events";
import { LEVELS, RESPONSES, levelRules, levelWords, responseWords, type Level, type NukeSettings, type NukeState, type Response } from "@/lib/protection";

const LEVEL_ICONS = { strict: ShieldPlus, balanced: ShieldCheck, relaxed: ShieldHalf };
export const RESPONSE_ICONS = { ban: Gavel, kick: DoorOpen, strip: UserMinus, observe: Eye };

export const levelOptions = (t: Copy) => LEVELS.map((value) => { const Icon = LEVEL_ICONS[value]; return { value, ...levelWords(value, t), icon: <Icon size={22} aria-hidden="true" />, badge: value === "balanced" ? t("Empfohlen", "Recommended") : undefined }; });
export const responseOptions = (t: Copy) => RESPONSES.map((value) => { const Icon = RESPONSE_ICONS[value]; const words = responseWords(value, t); return { value, name: words.name, text: words.text, icon: <Icon size={22} aria-hidden="true" />, badge: value === "ban" ? t("Empfohlen", "Recommended") : undefined }; });

/** Three questions, each already answered sensibly, and one look at everything before the start. */
export function AntinukeSetup({ guildId, state, busy, t, onStep, onFinish }: {
  guildId: string; state: NukeState; busy: boolean; t: Copy; onStep: (step: number) => void; onFinish: (settings: Partial<NukeSettings>) => void;
}) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState<"next" | "back" | null>(null);
  const [level, setLevel] = useState<Level>("balanced");
  const [response, setResponse] = useState<Response>("ban");
  const [restore, setRestore] = useState(true);
  const [channel, setChannel] = useState("");
  const [dm, setDm] = useState(true);
  const go = (next: number) => { setMoved(next > step ? "next" : "back"); setStep(next); onStep(next); };
  const pane = { back: moved === "back", moved: moved !== null };
  return <form className="ct-overview-card ct-setup" data-no-translate onSubmit={(event) => {
    event.preventDefault();
    if (step < 3) go(step + 1); else onFinish({ areas: levelRules(level, state.areas, state.settings.areas), response, restore, channel_id: channel || null, dm_owner: dm });
  }}>
    <SetupSteps names={[t("Stufe", "Level"), t("Maßnahme", "Action"), t("Meldungen", "Reports"), t("Prüfen", "Review")]} step={step} onStep={go} t={t} />
    {step === 0 && <StepPane key="level" {...pane} title={t("Wie schnell soll Anti-Nuke eingreifen?", "How quickly should Anti-Nuke step in?")} text={t("Gezählt wird je Person. Wer den Server besitzt, wird nie gestoppt.", "Each person is counted separately. Whoever owns the server is never stopped.")}>
      <OptionCards label={t("Stufe", "Level")} value={level} options={levelOptions(t)} onChange={setLevel} /></StepPane>}
    {step === 1 && <StepPane key="response" {...pane} title={t("Was passiert mit der Person?", "What happens to the person?")} text={t("Gilt auch für Bots, die außer Kontrolle geraten.", "Also applies to bots that get out of control.")}>
      <OptionCards label={t("Maßnahme", "Action")} value={response} options={responseOptions(t)} onChange={setResponse} />
      {response !== "observe" && <Setting title={t("Server wiederherstellen", "Restore the server")} text={t("Gelöschte Kanäle und Rollen kommen zurück. Nachrichten in gelöschten Kanälen sind verloren.", "Deleted channels and roles come back. Messages in deleted channels are lost.")}>
        {(id) => <DashboardToggle checked={restore} onChange={(event) => setRestore(event.target.checked)} aria-labelledby={id} />}</Setting>}</StepPane>}
    {step === 2 && <StepPane key="reports" {...pane} title={t("Wer erfährt von einem Angriff?", "Who hears about an attack?")} text={t("Meldungen nennen Personen. Nimm einen Kanal, den nur dein Team sieht.", "Reports name people. Pick a channel only your team can see.")}>
      <div className="ct-guard-form">
        <Setting title={t("Kanal", "Channel")} text={channel ? undefined : state.target ? t(`Ohne Auswahl: #${state.target.name}`, `Without a choice: #${state.target.name}`) : t("Ohne Auswahl legt CloudTIX bei Bedarf einen privaten Kanal an.", "Without a choice, CloudTIX creates a private channel when needed.")}>
          {() => <ChannelPicker guildId={guildId} value={channel} onChange={(next) => setChannel(next || "")} placeholder={t("Automatisch", "Automatic")} channelTypes={["0", "5"]} />}</Setting>
        <Setting title={t("Direktnachricht an die Serverinhaberin oder den Serverinhaber", "Direct message to the server owner")} text={t("Nur nach einem schweren Angriff, höchstens eine in 15 Minuten.", "Only after a serious attack, at most one in 15 minutes.")}>
          {(id) => <DashboardToggle checked={dm} onChange={(event) => setDm(event.target.checked)} aria-labelledby={id} />}</Setting>
      </div></StepPane>}
    {step === 3 && <StepPane key="review" {...pane} title={t("Passt alles?", "Everything right?")} text={t("Mit dem Start gilt der Schutz sofort. Ändern kannst du ihn jederzeit.", "The protection applies as soon as you start. You can change it at any time.")}>
      <Readiness t={t} issues={state.issues} rows={[[t("Stufe", "Level"), levelWords(level, t).name], [t("Maßnahme", "Action"), responseWords(response, t).name],
        [t("Wiederherstellen", "Restore"), restore && response !== "observe" ? t("An", "On") : t("Aus", "Off")], [t("Direktnachricht", "Direct message"), dm ? t("An", "On") : t("Aus", "Off")]]} /></StepPane>}
    <div className="ct-vanity-actions">
      {step > 0 && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => go(step - 1)}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>}
      <button type="submit" className="ct-hero-button" disabled={busy}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{step < 3 ? t("Weiter", "Continue") : t("Schutz starten", "Start the protection")}</button>
    </div>
  </form>;
}
