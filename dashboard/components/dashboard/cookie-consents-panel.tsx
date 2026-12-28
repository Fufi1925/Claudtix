"use client";

/**
 * Bestätigungen des Cookie-Hinweises, ein Eintrag je Browser.
 *
 * Es ist ein Nachweis der Kenntnisnahme, keine Einwilligung: Die Seite setzt
 * nur technisch notwendige Cookies. Für ein Löschverlangen nach Art. 17 DSGVO
 * gibt es das Löschen je Konto, weil niemand seine Browser-Kennung kennt.
 */

import React, { useCallback, useMemo, useState } from "react";
import { Trash2, UserX } from "lucide-react";
import { api } from "@/lib/api";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import { dateTime, number } from "@/lib/admin-format";
import { AdminLineChart } from "./admin-chart";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Button, DataTable, Empty, Figures, IconButton, Loaded, SearchField, Section, Segmented, Stack, Toolbar, useAction, useResource } from "./admin-ui";

interface ConsentRow { besucher_id: string; user_id: string; user_name: string; version: string; pfad: string; zuerst_at: number; zuletzt_at: number; anzahl: number; angemeldet: boolean }
interface Zahlen { gesamt: number; mit_konto: number; ohne_konto: number; heute: number; woche: number }

/** Ein Tagesstempel für die Achse. */
const tagKurz = (unix: number) => new Date(unix * 1000).toLocaleDateString(websiteLocale(), { day: "numeric", month: "short" });

export function CookieConsentsPanel() {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const [tage, setTage] = useState<"7" | "30" | "90">("30");
  const loadList = useCallback(async () => {
    const liste = await api.cookieConsents(500) as any;
    return { rows: (liste?.consents || []) as ConsentRow[], zahlen: (liste?.stats || null) as Zahlen | null };
  }, []);
  const loadCurve = useCallback(async () => ((await api.cookieConsentStats(Number(tage)) as any)?.verlauf || []) as Array<{ tag: number; anzahl: number }>, [tage]);
  const list = useResource(loadList), curve = useResource(loadCurve);
  const { busy, run } = useAction();
  const [query, setQuery] = useState("");
  const [auswahl, setAuswahl] = useState<"alle" | "konto">("alle");
  const [limit, setLimit] = useState(50);
  const rows = useMemo(() => list.data?.rows || [], [list.data]);
  const refresh = () => { void list.reload(); void curve.reload(); };
  const sichtbar = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => (auswahl === "alle" || row.angemeldet) && [row.user_id, row.user_name, row.besucher_id, row.pfad].join(" ").toLowerCase().includes(needle));
  }, [rows, query, auswahl]);
  const zeileLoeschen = async (row: ConsentRow) => {
    if (await confirm({ title: "Nachweis löschen?", message: `${row.user_name || row.user_id || "Ohne Konto"}, bestätigt am ${dateTime(row.zuerst_at)}.\n\nDer Hinweis erscheint in diesem Browser trotzdem nicht erneut.`, confirmLabel: "Löschen", destructive: true })
      && await run(row.besucher_id, () => api.cookieConsentDelete(row.besucher_id), "Nachweis gelöscht.")) refresh();
  };
  const kontoLoeschen = async (row: ConsentRow) => {
    const anzahl = rows.filter((entry) => entry.user_id === row.user_id).length;
    if (await confirm({ title: "Alles zu diesem Konto löschen?", message: `${row.user_name || row.user_id}: betrifft ${anzahl} ${anzahl === 1 ? "Eintrag" : "Einträge"} und damit jeden Browser dieses Kontos. Das ist der Weg für ein Löschverlangen nach Art. 17 DSGVO.`, confirmLabel: "Alles löschen", destructive: true })
      && await run(row.besucher_id, () => api.cookieConsentDeleteUser(row.user_id), (answer) => `Gelöschte Einträge: ${answer?.deleted ?? 0}`)) refresh();
  };
  return (
    <Stack>
      <DashboardReloadAction onReload={refresh} busy={list.busy || curve.busy} label="Aktualisieren" />
      <Loaded resource={list} figures={4} rows={6}>{({ zahlen }) => <>
        <Figures items={[{ label: "Bestätigungen", value: number(zahlen?.gesamt ?? 0) }, { label: "Mit Discord-Konto", value: number(zahlen?.mit_konto ?? 0) }, { label: "Letzte 24 Std.", value: number(zahlen?.heute ?? 0) }, { label: "Letzte 7 Tage", value: number(zahlen?.woche ?? 0) }]} />
        <Section title="Neue Bestätigungen" hint="Jeder Browser zählt einmal, am Tag seiner ersten Bestätigung." actions={<Segmented label="Zeitraum" value={tage} onChange={setTage} options={[{ value: "7", label: "7 Tage" }, { value: "30", label: "30 Tage" }, { value: "90", label: "90 Tage" }]} />}>
          <Loaded resource={curve} rows={3}>{(verlauf) => verlauf.length > 1 ? <AdminLineChart label="Neue Bestätigungen pro Tag" labels={verlauf.map((punkt) => tagKurz(punkt.tag))} series={[{ key: "consents", name: "Bestätigungen", values: verlauf.map((punkt) => punkt.anzahl) }]} /> : <Empty title="Noch zu wenig Daten" />}</Loaded>
        </Section>
        <div>
          <Toolbar><SearchField value={query} onChange={setQuery} placeholder="Name, Discord-ID oder Kennung" /><Segmented label="Auswahl" value={auswahl} onChange={setAuswahl} options={[{ value: "alle", label: "Alle" }, { value: "konto", label: "Mit Konto" }]} /></Toolbar>
          <Section flush>{!sichtbar.length ? <Empty title={rows.length ? "Kein Eintrag gefunden" : "Noch hat niemand den Hinweis bestätigt"} /> : <DataTable label="Bestätigungen" rows={sichtbar.slice(0, limit)} rowKey={(row) => row.besucher_id} columns={[
            { id: "who", label: "Wer", cell: (row) => <span className="adm-person"><span><b data-no-translate>{row.user_name || row.user_id || <span className="adm-muted">Ohne Konto</span>}</b><small className="adm-code" data-no-translate>{row.user_id || row.besucher_id}</small></span></span> },
            { id: "first", label: "Bestätigt", cell: (row) => dateTime(row.zuerst_at) },
            { id: "last", label: "Zuletzt", cell: (row) => row.anzahl > 1 ? <>{dateTime(row.zuletzt_at)} <span className="adm-muted">({number(row.anzahl)}×)</span></> : <span className="adm-muted">—</span> },
            { id: "page", label: "Seite", cell: (row) => <span data-no-translate>{row.pfad || "/"}</span> },
            { id: "version", label: "Fassung", cell: (row) => <span data-no-translate>{row.version || "—"}</span> },
            { id: "actions", label: "Löschen", hideLabel: true, align: "end", cell: (row) => <span className="adm-actions" style={{ justifyContent: "flex-end", flexWrap: "nowrap", gap: 0 }}>
              {row.angemeldet && <IconButton icon={UserX} label="Alles zu diesem Konto löschen" disabled={Boolean(busy)} onClick={() => void kontoLoeschen(row)} />}
              <IconButton icon={Trash2} tone="danger" label="Nur diesen Nachweis löschen" busy={busy === row.besucher_id} disabled={Boolean(busy)} onClick={() => void zeileLoeschen(row)} /></span> },
          ]} />}</Section>
          {sichtbar.length > limit && <div className="adm-pager"><Button tone="plain" onClick={() => setLimit(limit + 100)}>Weitere anzeigen</Button><span>{number(limit)} von {number(sichtbar.length)}</span></div>}
          <p className="adm-small adm-muted" style={{ marginTop: 14 }}>IP-Adresse und Browser werden nicht gespeichert. Die Kennung ist eine Zufallszahl. Nach 400 Tagen wird jeder Eintrag automatisch gelöscht.</p>
        </div>
      </>}</Loaded>
    </Stack>
  );
}
