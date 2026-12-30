"use client";

/**
 * Premium aus Sicht des Teams.
 *
 * Die Einheit ist das Konto, nicht der Lizenz-Key: Wer mehrere Keys hatte,
 * steht hier einmal, mit dem Datum, das auch die Person selbst sieht. Was
 * zuerst abläuft, steht oben.
 */

import React, { useCallback, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";
import { PremiumTrials } from "@/components/dashboard/premium-trials";
import { PremiumServerAdmin } from "@/components/dashboard/premium-server-admin";
import { PremiumKeys } from "@/components/dashboard/premium-keys";
import { PremiumCodes } from "@/components/dashboard/premium-codes";
import { PremiumBoostsAdmin } from "./premium-boosts-admin";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Avatar, Button, CopyId, Dialog, Empty, Facts, Field, Figures, IconButton, Input, Loaded, MasterDetail, Pager, Row, Rows, SearchField, Section, Segmented, Select, Setting, Status, Toggle, useAction, useResource } from "./admin-ui";

type Bereich = "konten" | "server" | "boosts" | "codes" | "probewochen" | "archiv";
const BEREICHE: Array<{ id: Bereich; label: string }> = [
  { id: "konten", label: "Konten" }, { id: "server", label: "Server" }, { id: "boosts", label: "Boost-Prüfungen" },
  { id: "codes", label: "Codes" }, { id: "probewochen", label: "Probewochen" }, { id: "archiv", label: "Lizenz-Keys" },
];

export function PremiumAdmin() {
  const [bereich, setBereich] = useState<Bereich>("konten");
  return (
    <div className="adm-stack">
      <Segmented label="Premium-Bereich" value={bereich} onChange={setBereich} options={BEREICHE.map((item) => ({ value: item.id, label: item.label }))} />
      {bereich === "konten" && <Konten />}
      {bereich === "server" && <PremiumServerAdmin />}
      {bereich === "boosts" && <PremiumBoostsAdmin />}
      {bereich === "codes" && <PremiumCodes />}
      {bereich === "probewochen" && <PremiumTrials />}
      {bereich === "archiv" && <PremiumKeys />}
    </div>
  );
}

interface Konto {
  user_id: string; user_name: string; avatar: string; premium: boolean; lifetime: boolean; expires_at: number | null;
  duration_days: number; since: number | null; keys_total: number; keys_active: number; revoked: number; note: string; via_trial: boolean; source: string;
}
type Zahlen = { expiring_soon?: number; active?: number; trials?: number; expired?: number };
type Filter = "alle" | "aktiv" | "bald" | "probewoche" | "beendet";
const PAGE = 30;

/** Verbleibende Tage. `null`, wenn es nie abläuft. */
function tageUebrig(sekunden?: number | null) {
  return sekunden ? Math.max(0, Math.ceil((sekunden * 1000 - Date.now()) / 86_400_000)) : null;
}
/** Läuft in den nächsten sieben Tagen ab. Dieselbe Grenze wie im Bot. */
function laeuftBaldAb(k: Konto) {
  const uebrig = tageUebrig(k.expires_at);
  return k.premium && !k.lifetime && uebrig !== null && uebrig <= 7;
}
const FILTER: Record<Filter, (k: Konto) => boolean> = {
  alle: () => true, aktiv: (k) => k.premium, bald: laeuftBaldAb, probewoche: (k) => k.premium && k.via_trial, beendet: (k) => !k.premium,
};
function Ablauf({ konto }: { konto: Konto }) {
  if (!konto.premium) return <Status>Beendet</Status>;
  if (konto.lifetime) return <Status tone="ok">Unbegrenzt</Status>;
  const uebrig = tageUebrig(konto.expires_at);
  return <Status tone={laeuftBaldAb(konto) ? "warn" : "ok"}>{uebrig === 1 ? "Noch 1 Tag" : `Noch ${uebrig} Tage`}</Status>;
}

function Konten() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const antwort = await api.listPremiumAccounts(300);
    return { konten: (antwort?.accounts ?? []) as Konto[], zahlen: (antwort?.stats ?? {}) as Zahlen };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<Filter>("alle");
  const [suche, setSuche] = useState("");
  const [offen, setOffen] = useState<string | null>(null);
  const [vergabe, setVergabe] = useState(false);
  const [page, setPage] = useState(1);
  const konten = useMemo(() => resource.data?.konten || [], [resource.data]);
  const gefiltert = useMemo(() => {
    const begriff = suche.trim().toLowerCase();
    return konten.filter((k) => FILTER[filter](k) && (!begriff || `${k.user_id} ${k.user_name || ""} ${k.note || ""}`.toLowerCase().includes(begriff)));
  }, [konten, filter, suche]);
  const pages = Math.max(1, Math.ceil(gefiltert.length / PAGE));
  const current = Math.min(page, pages);
  const auswahl = konten.find((k) => k.user_id === offen) || null;
  const waehle = (next: Filter) => { setFilter(next); setPage(1); };

  const entziehen = async (k: Konto) => {
    if (!await confirm({
      title: "Premium entziehen?", confirmLabel: "Entziehen", destructive: true,
      message: `${k.user_name || k.user_id} verliert Premium auf beiden Bots. Eine laufende Probewoche endet ebenfalls.`,
    })) return;
    if (await run(k.user_id, () => api.revokePremiumAccount(k.user_id), (res) => res?.trial_ended ? "Premium entzogen, Probewoche beendet." : "Premium entzogen.")) await resource.reload();
  };

  return <>
    <DashboardPrimaryAction><button type="button" onClick={() => setVergabe(true)}><Plus size={16} aria-hidden="true" />Premium vergeben</button></DashboardPrimaryAction>
    <Loaded resource={resource} rows={7} figures={4}>{({ zahlen }) => <>
      <Figures items={[
        { label: "Läuft bald ab", value: number(zahlen.expiring_soon ?? 0), note: "in 7 Tagen", tone: zahlen.expiring_soon ? "warn" : undefined, onClick: () => waehle("bald") },
        { label: "Mit Premium", value: number(zahlen.active ?? 0), onClick: () => waehle("aktiv") },
        { label: "In der Probewoche", value: number(zahlen.trials ?? 0), onClick: () => waehle("probewoche") },
        { label: "Beendet", value: number(zahlen.expired ?? 0), onClick: () => waehle("beendet") },
      ]} />
      <MasterDetail title={auswahl ? <span data-no-translate>{auswahl.user_name || "Unbekannt"}</span> : "Konto"} onClose={() => setOffen(null)} hint="Wähle links ein Konto."
        list={<>
          <div className="adm-toolbar">
            <SearchField value={suche} onChange={(value) => { setSuche(value); setPage(1); }} placeholder="Name, Konto-ID oder Notiz" label="Konten durchsuchen" />
            <Select aria-label="Konten filtern" value={filter} onChange={waehle} options={([["alle", "Alle Konten"], ["aktiv", "Mit Premium"], ["bald", "Läuft bald ab"], ["probewoche", "Probewoche"], ["beendet", "Beendet"]] as const).map(([value, label]) => ({ value, label }))} />
            <IconButton icon={RefreshCw} label="Premium-Konten aktualisieren" busy={resource.busy} onClick={() => void resource.reload()} />
          </div>
          <Section flush>{!gefiltert.length ? <Empty title={konten.length ? "Kein Konto passt" : "Noch hat niemand Premium"}>{!konten.length && "Konten erscheinen hier, sobald Premium vergeben wird."}</Empty>
            : <Rows label="Premium-Konten">{gefiltert.slice((current - 1) * PAGE, current * PAGE).map((k) => (
              <Row key={k.user_id} selected={offen === k.user_id} muted={!k.premium} onOpen={() => setOffen(k.user_id)} lead={<Avatar src={k.avatar} name={k.user_name} size={36} />}
                title={<span data-no-translate>{k.user_name || k.user_id}</span>} meta={k.premium && !k.lifetime ? `Bis ${date(k.expires_at)}` : k.via_trial ? "Probewoche" : `Seit ${date(k.since)}`} trailing={<Ablauf konto={k} />} />
            ))}</Rows>}</Section>
          <Pager page={current} pages={pages} onPage={setPage} />
        </>}
        detail={auswahl && <>
          <p style={{ marginBottom: 12 }}><Ablauf konto={auswahl} /></p>
          <Facts items={[
            ["Konto-ID", <CopyId key="id" value={auswahl.user_id} />],
            ["Seit", date(auswahl.since)],
            ["Bis", auswahl.lifetime ? "Unbegrenzt" : date(auswahl.expires_at)],
            ["Laufzeit", auswahl.lifetime ? "Unbegrenzt" : auswahl.duration_days ? `${auswahl.duration_days} Tage` : "—"],
            ["Lizenzen", auswahl.keys_total === 0 && auswahl.via_trial ? "Nur Probewoche" : auswahl.revoked > 0 ? `${auswahl.keys_active} aktiv, ${auswahl.revoked} gesperrt` : `${auswahl.keys_active} aktiv`],
            ...(auswahl.note ? [["Notiz", <span key="n" data-no-translate className="adm-prose">{auswahl.note}</span>] as [string, React.ReactNode]] : []),
          ]} />
          {auswahl.premium && <div className="adm-block"><Button tone="danger" busy={busy === auswahl.user_id} disabled={Boolean(busy)} onClick={() => void entziehen(auswahl)}>Premium entziehen</Button></div>}
        </>} />
    </>}</Loaded>
    {vergabe && <PremiumGrant onClose={() => setVergabe(false)} onDone={() => { setVergabe(false); void resource.reload(); }} />}
  </>;
}

/** Premium vergeben. Mit `userId` steht das Konto fest, etwa auf der Personenseite. */
export function PremiumGrant({ userId, onClose, onDone }: { userId?: string; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [id, setId] = useState(userId || "");
  const [tage, setTage] = useState("30");
  const [dauerhaft, setDauerhaft] = useState(false);
  const [notiz, setNotiz] = useState("");
  const idGueltig = /^\d{15,25}$/.test(id);
  const tageGueltig = dauerhaft || (/^\d+$/.test(tage) && Number(tage) >= 1);
  return (
    <Dialog title="Premium vergeben" description="Für Support-Fälle und Zusagen. Gilt sofort auf beiden Bots." busy={Boolean(busy)} onClose={onClose}
      footer={<><Button disabled={Boolean(busy)} onClick={onClose}>Abbrechen</Button><Button tone="primary" type="submit" form="premium-vergabe" busy={Boolean(busy)} disabled={!idGueltig || !tageGueltig}>Vergeben</Button></>}>
      <form id="premium-vergabe" className="adm-form" onSubmit={async (event) => {
        event.preventDefault();
        if (await run("vergabe", () => api.grantPremiumAccount(id, Number(tage), notiz.trim(), dauerhaft), dauerhaft ? "Premium dauerhaft vergeben." : `Premium für ${tage} Tage vergeben.`)) onDone();
      }}>
        <Field label="Discord-ID des Kontos" error={id && !idGueltig && "Eine Discord-ID hat 15 bis 25 Ziffern."}><Input data-initial-focus={!userId || undefined} readOnly={Boolean(userId)} inputMode="numeric" autoComplete="off" value={id} onChange={(event) => setId(event.target.value.replace(/\D/g, ""))} /></Field>
        <Setting title="Unbegrenzt" hint="Läuft nicht ab, bis das Team es entzieht."><Toggle label="Unbegrenzt" checked={dauerhaft} onChange={setDauerhaft} /></Setting>
        {!dauerhaft && <Field label="Laufzeit in Tagen" error={!tageGueltig && "Mindestens ein ganzer Tag."}><Input inputMode="numeric" value={tage} onChange={(event) => setTage(event.target.value.replace(/\D/g, ""))} /></Field>}
        <Field label="Notiz" optional hint="Nur für das Team sichtbar."><Input value={notiz} placeholder="Zum Beispiel: Ausgleich für den Ausfall am 12." onChange={(event) => setNotiz(event.target.value)} /></Field>
      </form>
    </Dialog>
  );
}
