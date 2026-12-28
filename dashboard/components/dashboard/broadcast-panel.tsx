"use client";

/**
 * Rundruf an alle Server. Eine verschickte Nachricht lässt sich nicht
 * zurückholen, deshalb führt der Weg über Vorschau, Test und Rückfrage.
 */

import React, { useCallback, useMemo, useState } from "react";
import { CalendarClock, Eye, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { dateTime, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { EmojiText } from "@/components/dashboard/emoji-field";
import { DiscordEmojiText } from "@/components/dashboard/discord-emoji";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Button, Dialog, Empty, Field, Input, Loaded, Notice, Row, Rows, Section, Select, Split, Stack, Status, useAction, useResource, type Tone } from "./admin-ui";

const TONES = [
  { id: "info", label: "Neutral", colour: "#3d7cff" },
  { id: "success", label: "Gut", colour: "#2ecc71" },
  { id: "warning", label: "Achtung", colour: "#f1c40f" },
  { id: "error", label: "Dringend", colour: "#e74c3c" },
  { id: "brand", label: "Marke", colour: "#5865f2" },
];
const STATES: Record<string, [string, Tone]> = {
  draft: ["Entwurf", "idle"], scheduled: ["Eingeplant", "info"], sending: ["Wird gesendet", "warn"], sent: ["Verschickt", "ok"], cancelled: ["Zurückgenommen", "idle"],
};

export function BroadcastPanel({ guilds = [] }: { guilds?: Array<{ id: string; name: string }> }) {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(() => api.getBroadcasts() as Promise<any>, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [plan, setPlan] = useState<any>(null);
  const [opened, setOpened] = useState<any>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState("info");
  const [imageUrl, setImageUrl] = useState("");
  const [target, setTarget] = useState("channel");
  const [scheduleAt, setScheduleAt] = useState("");
  const [testGuild, setTestGuild] = useState("");
  const payload = useMemo(() => ({ title: title.trim(), message: message.trim(), tone, image_url: imageUrl.trim(), target }), [title, message, tone, imageUrl, target]);
  const badImage = Boolean(payload.image_url) && !/^https:\/\/\S+$/.test(payload.image_url);
  const at = scheduleAt ? Math.floor(new Date(scheduleAt).getTime() / 1000) : null;
  const past = at != null && at * 1000 <= Date.now();
  const ready = Boolean(payload.message) && !badImage && !past;
  const color = TONES.find((entry) => entry.id === tone)!.colour;

  const send = async () => {
    // Ohne frische Vorschau ist unbekannt, wie viele Server die Nachricht erreicht.
    let current = plan;
    if (!current) {
      await run("plan", async () => { current = await api.previewBroadcast(payload); setPlan(current); });
      if (!current) return;
    }
    if (!await confirm({
      title: at ? "Rundruf einplanen?" : "Rundruf jetzt senden?", destructive: !at, confirmLabel: at ? "Einplanen" : "An alle senden",
      message: at ? `Die Nachricht geht am ${dateTime(at)} an ${number(current.reachable)} Server. Bis dahin kannst du sie zurücknehmen.`
        : `Die Nachricht geht sofort an ${number(current.reachable)} Server und lässt sich nicht zurückholen.`,
    })) return;
    if (await run("send", () => api.sendBroadcast({ ...payload, send_at: at }), (result) => result?.result || "Verschickt.")) {
      setMessage(""); setTitle(""); setScheduleAt(""); setImageUrl(""); setPlan(null);
      await resource.reload();
    }
  };
  const open = async (id: number) => {
    try { setOpened(await api.getBroadcast(id)); } catch (error) { toast.error(error instanceof Error ? error.message : "Konnte nicht geladen werden."); }
  };

  return (
    <Stack>
      <DashboardPrimaryAction><button type="button" disabled={!ready || Boolean(busy)} aria-busy={busy === "send"} onClick={() => void send()}>{at ? <CalendarClock size={16} /> : <Send size={16} />}{at ? "Einplanen" : "An alle senden"}</button></DashboardPrimaryAction>
      <Split ratio="main">
        <Section title="Nachricht">
          <div className="adm-form">
            <div className="adm-field"><span className="adm-small">Überschrift</span><EmojiText value={title} onChange={setTitle} limit={200} inputLabel="Überschrift" placeholder="Nachricht vom Bot-Team" className="adm-input" /></div>
            <div className="adm-field"><span className="adm-small">Text</span><EmojiText value={message} onChange={setMessage} rows={7} limit={3500} showCount inputLabel="Text" placeholder="Was alle Server wissen sollen" className="adm-input" /></div>
            <div className="adm-field"><span className="adm-small">Farbe</span><div role="radiogroup" aria-label="Farbe" className="adm-pick">{TONES.map((entry) => <button key={entry.id} type="button" role="radio" aria-checked={tone === entry.id} onClick={() => setTone(entry.id)}><i className="adm-swatch" style={{ background: entry.colour }} aria-hidden="true" />{entry.label}</button>)}</div></div>
            <Field label="Bild" optional error={badImage && "Die Adresse muss mit https:// beginnen."}><Input type="url" value={imageUrl} placeholder="https://" onChange={(event) => setImageUrl(event.target.value)} /></Field>
          </div>
        </Section>
        <div className="adm-sticky adm-stack">
          <Section title="So kommt es an" surface={false}>
            <div className="adm-discord" data-theme-fixed="dark" style={{ "--tone": color } as React.CSSProperties}><div>
              <b><DiscordEmojiText text={title || "Nachricht vom Bot-Team"} /></b>
              <p>{message ? <DiscordEmojiText text={message} /> : <span style={{ opacity: .6 }}>Dein Text erscheint hier.</span>}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {payload.image_url && !badImage && <img src={payload.image_url} alt="" style={{ marginTop: 12, borderRadius: 4, maxHeight: 220 }} />}
            </div></div>
          </Section>
          <Section title="Zustellung">
            <div className="adm-form">
              <Field label="Ziel"><Select value={target} onChange={(value) => { setTarget(value); setPlan(null); }} options={(resource.data?.targets || []).map((entry: any) => ({ value: entry.id, label: entry.label }))} placeholder="Ziel wählen" /></Field>
              <Field label="Zeitpunkt" optional hint="Leer bedeutet sofort. Eingeplante Nachrichten kannst du zurücknehmen." error={past && "Der Zeitpunkt liegt in der Vergangenheit."}><Input type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} /></Field>
              <Button icon={Eye} busy={busy === "plan"} disabled={!payload.message || badImage} onClick={() => void run("plan", async () => setPlan(await api.previewBroadcast(payload)))}>Empfänger prüfen</Button>
              {plan && <details><summary>{number(plan.reachable)} von {number(plan.guilds)} Servern erreichbar</summary><div className="adm-scroll"><Rows>{(plan.plan || []).map((entry: any) => <Row key={entry.guild_id} title={<span data-no-translate>{entry.guild_name}</span>} trailing={<Status tone={entry.reachable ? "ok" : "bad"}>{entry.channel ? <span data-no-translate>#{entry.channel}</span> : entry.owner ? "Direktnachricht" : "Kein Weg"}</Status>} />)}</Rows></div></details>}
            </div>
          </Section>
          <Section title="Testen" hint="Schickt die Nachricht an einen einzigen Server.">
            <div className="adm-form">
              <Select aria-label="Server für den Test" literal value={testGuild} onChange={setTestGuild} placeholder="Server wählen" options={guilds.map((guild) => ({ value: String(guild.id), label: guild.name }))} />
              <Button busy={busy === "test"} disabled={!payload.message || badImage || !testGuild} onClick={() => void run("test", () => api.testBroadcast({ ...payload, guild_id: testGuild }), (result) => result?.result || "Test verschickt.").then((ok) => { if (ok) void resource.reload(); })}>Test senden</Button>
            </div>
          </Section>
        </div>
      </Split>
      <Section title="Verlauf" flush>
        <Loaded resource={resource} rows={3}>{(data) => !data.broadcasts?.length ? <Empty title="Noch nichts verschickt" /> : <Rows label="Bisherige Nachrichten">{data.broadcasts.map((entry: any) => {
          const [label, state] = STATES[entry.status] || [entry.status, "idle" as Tone];
          return <Row key={entry.id} onOpen={() => void open(entry.id)} title={<span data-no-translate>{entry.title || entry.message.slice(0, 80)}</span>}
            meta={<>{entry.status === "scheduled" ? <>Geht raus am {dateTime(entry.send_at)}</> : dateTime(entry.created_at)}{entry.status === "sent" && <> · {number(entry.delivered)} zugestellt</>}{entry.failed > 0 && <> · {number(entry.failed)} fehlgeschlagen</>}</>}
            trailing={<><Status tone={entry.failed > 0 ? "warn" : state}>{label}</Status>
              {entry.status === "scheduled" && <Button disabled={Boolean(busy)} onClick={async () => {
                if (await confirm({ title: "Rundruf zurücknehmen?", message: "Die eingeplante Nachricht wird nicht verschickt.", confirmLabel: "Zurücknehmen", destructive: true }) && await run(`${entry.id}`, () => api.cancelBroadcast(entry.id), "Zurückgenommen.")) await resource.reload();
              }}>Zurücknehmen</Button>}</>} />;
        })}</Rows>}</Loaded>
      </Section>
      {opened && <Dialog size="sheet" title={<span data-no-translate>{opened.title || "Ohne Überschrift"}</span>} description={`${number(opened.delivered)} zugestellt, ${number(opened.failed)} fehlgeschlagen`} onClose={() => setOpened(null)}
        footer={opened.failed > 0 && <Button tone="primary" icon={RotateCcw} busy={busy === "resend"} onClick={async () => {
          if (await run("resend", () => api.resendBroadcast(opened.id), (result) => result?.result || "Erneut gesendet.")) { setOpened(null); await resource.reload(); }
        }}>Fehlgeschlagene erneut senden</Button>}>
        {opened.message && <Notice><p className="adm-prose" data-no-translate>{opened.message}</p></Notice>}
        {!opened.results?.length ? <Empty title="Noch keine Ergebnisse" /> : <Rows label="Zustellung je Server">{[...opened.results].sort((a: any, b: any) => Number(a.ok) - Number(b.ok)).map((entry: any) => <Row key={entry.guild_id} title={<span data-no-translate>{entry.guild_name || entry.guild_id}</span>} meta={entry.detail} trailing={<Status tone={entry.ok ? "ok" : "bad"}>{entry.ok ? "Zugestellt" : "Fehlgeschlagen"}</Status>} />)}</Rows>}
      </Dialog>}
    </Stack>
  );
}
