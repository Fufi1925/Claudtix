"use client";

/**
 * Lizenz-Keys. Premium hängt heute am Konto; Keys müssen trotzdem einsehbar
 * und sperrbar bleiben. Gespeichert ist nur ihre Prüfsumme, der Klartext
 * erscheint deshalb genau einmal nach dem Erstellen.
 */

import React, { useCallback, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { dateTime, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Dialog, Empty, Facts, Field, Figures, Input, Loaded, Notice, Pager, SearchField, Section, Segmented, Select, Status, Tone, Toolbar, copyText, errorText, useAction, useResource } from "./admin-ui";

type KeyState = "active" | "unclaimed" | "expired" | "revoked";
interface KeyRow {
  key_hash: string; product: string; duration: number; created_at: number | null; created_by: string | null; created_name: string; note: string;
  redeemed_by: string | null; redeemed_name: string; redeemed_at: number | null; expires_at: number | null; revoked: number;
}
const STATES: Record<KeyState, { label: string; tone: Tone }> = {
  active: { label: "Aktiv", tone: "ok" }, unclaimed: { label: "Offen", tone: "info" }, expired: { label: "Abgelaufen", tone: "idle" }, revoked: { label: "Gesperrt", tone: "bad" },
};
const ORDER = Object.keys(STATES) as KeyState[];
const PAGE = 30;
function stateOf(row: KeyRow): KeyState {
  if (row.revoked) return "revoked";
  if (!row.redeemed_by) return "unclaimed";
  return row.expires_at && row.expires_at * 1000 <= Date.now() ? "expired" : "active";
}
const owner = (row: KeyRow) => row.redeemed_name || row.redeemed_by || "";

export function PremiumKeys() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const res = await api.listPremiumKeys(500);
    return { rows: (res?.keys || []) as KeyRow[], role: res?.role || null, stats: res?.stats || {}, pepper: Boolean(res?.pepper_set), token: Boolean(res?.partner_token_set), url: Boolean(res?.template_url_set) };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<"all" | KeyState>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"created" | "expires" | "state">("created");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [minting, setMinting] = useState(false);
  const rows = useMemo(() => resource.data?.rows || [], [resource.data]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => (filter === "all" || stateOf(row) === filter) && `${row.redeemed_by || ""} ${row.redeemed_name || ""} ${row.note || ""} ${row.key_hash}`.toLowerCase().includes(needle))
      .sort((a, b) => sortBy === "state" ? ORDER.indexOf(stateOf(a)) - ORDER.indexOf(stateOf(b))
        // Unbegrenzte Keys laufen nie ab und stehen deshalb hinten.
        : sortBy === "expires" ? (a.expires_at ?? Number.MAX_SAFE_INTEGER) - (b.expires_at ?? Number.MAX_SAFE_INTEGER) : (b.created_at ?? 0) - (a.created_at ?? 0));
  }, [rows, filter, query, sortBy]);
  // Nur was noch in der Liste steht, darf eine Sammelaktion treffen.
  const chosen = useMemo(() => rows.filter((row) => selected.has(row.key_hash)).map((row) => row.key_hash), [rows, selected]);
  const allShown = visible.length > 0 && visible.every((row) => selected.has(row.key_hash));
  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = Math.min(page, pages);
  const pick = (hashes: string[], on: boolean) => setSelected((old) => { const next = new Set(old); hashes.forEach((hash) => on ? next.add(hash) : next.delete(hash)); return next; });

  const runOne = async (row: KeyRow, what: "revoke" | "unrevoke" | "delete") => {
    if (what !== "unrevoke" && !await confirm(what === "delete"
      ? { title: "Key endgültig löschen?", message: "Der Eintrag verschwindet samt Verlauf und lässt sich nicht wiederherstellen.", confirmLabel: "Löschen", destructive: true }
      : { title: "Key sperren?", message: "Premium endet sofort, auch im Template-Bot. Die Sperre lässt sich aufheben.", confirmLabel: "Sperren", destructive: true })) return;
    if (await run(row.key_hash, () => what === "delete" ? api.deletePremiumKey(row.key_hash) : api.revokePremiumKey(row.key_hash, what === "unrevoke"), (res) => res?.result || "Erledigt.")) await resource.reload();
  };
  const runBulk = async (what: "revoke" | "delete") => {
    const count = chosen.length;
    if (!count || !await confirm({ title: what === "delete" ? `${count} Keys löschen?` : `${count} Keys sperren?`, confirmLabel: what === "delete" ? "Löschen" : "Sperren", destructive: true,
      message: what === "delete" ? "Die ausgewählten Einträge verschwinden endgültig." : "Für alle ausgewählten Keys endet Premium sofort." })) return;
    await run("bulk", async () => {
      let failed = 0;
      // Ein Fehler hält die übrigen nicht auf.
      for (const hash of chosen) try { await (what === "delete" ? api.deletePremiumKey(hash) : api.revokePremiumKey(hash, false)); } catch { failed += 1; }
      if (failed) toast.warning(`${count - failed} erledigt, ${failed} fehlgeschlagen.`); else toast.success(`${count} Keys bearbeitet.`);
      setSelected(new Set());
    });
    await resource.reload();
  };
  const exportCsv = () => {
    const cell = (value: unknown) => { const text = String(value ?? ""); return `"${(/^[=+@\-\t\r\n]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
    const lines = visible.map((row) => [STATES[stateOf(row)].label, row.redeemed_by, row.redeemed_name, row.duration === 0 ? "unbegrenzt" : row.duration, dateTime(row.created_at), dateTime(row.redeemed_at), row.expires_at ? dateTime(row.expires_at) : "nie", row.note, row.key_hash].map(cell).join(","));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + ["status,besitzer_id,besitzer_name,laufzeit_tage,erstellt,eingeloest,laeuft_ab,notiz,hash", ...lines].join("\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `premium-keys-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Lizenz-Keys aktualisieren" />
    <Loaded resource={resource} rows={7} figures={4}>{({ role, stats, pepper, token, url }) => {
      const problems = [
        !pepper && ["PREMIUM_KEY_PEPPER", "Ohne diesen Wert lassen sich keine Keys erstellen. Wird er geändert, verfallen alle bisherigen."],
        !token && ["PREMIUM_PARTNER_TOKEN", "Der Template-Bot kann nicht nachfragen, wer Premium hat."],
        !url && ["TEMPLATE_BOT_URL", "Sperren wirken im Template-Bot erst nach bis zu fünf Minuten."],
      ].filter(Boolean) as string[][];
      return <>
        {problems.length > 0 && <Notice tone="warn" title="Einrichtung unvollständig"><ul className="adm-bullets">{problems.map(([code, text]) => <li key={code}><span data-no-translate>{code}</span>: <span>{text}</span></li>)}</ul></Notice>}
        <Figures items={[
          { label: "Aktiv", value: number(stats.active ?? 0), note: `${stats.lifetime ?? 0} davon unbegrenzt` },
          { label: "Nicht eingelöst", value: number(stats.unclaimed ?? 0) },
          { label: "Läuft bald ab", value: number(stats.expiring_soon ?? 0), note: "in 7 Tagen", tone: stats.expiring_soon ? "warn" : undefined, onClick: () => { setFilter("active"); setSortBy("expires"); setPage(1); } },
          { label: "Neu in 30 Tagen", value: number(stats.created_30d ?? 0), note: `${stats.total ?? 0} insgesamt` },
        ]} />
        <p className="adm-muted">Premium-Rolle: {!role?.configured ? "nicht eingerichtet. Die Rollen-ID steht unter Bot-Einstellungen." : role.ok ? <><span data-no-translate>{role.name}</span>, {number(role.members ?? 0)} Mitglieder. Abgleich alle 10 Minuten.</> : role.problem}</p>
        <Toolbar>
          <SearchField value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Name, ID, Notiz oder Prüfsumme" label="Keys durchsuchen" />
          <Select aria-label="Sortierung" value={sortBy} onChange={setSortBy} options={[{ value: "created", label: "Neueste zuerst" }, { value: "expires", label: "Bald ablaufende zuerst" }, { value: "state", label: "Nach Status" }]} />
          <Button icon={Download} disabled={!visible.length} onClick={exportCsv}>CSV</Button>
          <Button tone="primary" icon={Plus} onClick={() => setMinting(true)}>Key erstellen</Button>
        </Toolbar>
        <Segmented label="Keys filtern" value={filter} onChange={(value) => { setFilter(value); setPage(1); }} options={[{ value: "all", label: "Alle", count: rows.length }, ...ORDER.map((state) => ({ value: state, label: STATES[state].label, count: rows.filter((row) => stateOf(row) === state).length }))]} />
        <Section flush>
          {visible.length > 0 && <div className="adm-selectbar">
            <label className="adm-check"><input type="checkbox" checked={allShown} onChange={() => pick(visible.map((row) => row.key_hash), !allShown)} /><span>{chosen.length ? `${chosen.length} ausgewählt` : `Alle ${visible.length} auswählen`}</span></label>
            {chosen.length > 0 && <div className="adm-actions"><Button busy={busy === "bulk"} disabled={Boolean(busy)} onClick={() => void runBulk("revoke")}>Sperren</Button><Button tone="danger" disabled={Boolean(busy)} onClick={() => void runBulk("delete")}>Löschen</Button><Button tone="plain" onClick={() => setSelected(new Set())}>Auswahl aufheben</Button></div>}
          </div>}
          {!visible.length ? <Empty title={rows.length ? "Kein Key passt" : "Noch kein Key erstellt"} /> : <ul className="adm-rows">{visible.slice((current - 1) * PAGE, current * PAGE).map((row) => {
            const state = stateOf(row);
            return <li key={row.key_hash} className="adm-keyrow" data-selected={selected.has(row.key_hash) || undefined}>
              <label className="adm-check"><input type="checkbox" checked={selected.has(row.key_hash)} aria-label={`Key ${owner(row) || row.key_hash.slice(0, 8)} auswählen`} onChange={() => pick([row.key_hash], !selected.has(row.key_hash))} /></label>
              <details>
                <summary><span className="adm-row-text"><b>{owner(row) ? <span data-no-translate>{owner(row)}</span> : "Nicht eingelöst"}</b><small>{row.duration === 0 ? "Unbegrenzt" : `${row.duration} Tage`}{row.note && <> · <span data-no-translate>{row.note}</span></>}</small></span><Status tone={STATES[state].tone}>{STATES[state].label}</Status></summary>
                <Facts items={[
                  ["Erstellt", dateTime(row.created_at)], ["Erstellt von", <span key="c" data-no-translate>{row.created_name || row.created_by || "—"}</span>],
                  ["Eingelöst", dateTime(row.redeemed_at)], ["Eingelöst von", row.redeemed_by ? <CopyId key="r" value={row.redeemed_by} /> : "—"],
                  ["Läuft ab", row.redeemed_by && !row.expires_at ? "Nie" : dateTime(row.expires_at)], ["Produkt", <span key="p" data-no-translate>{row.product}</span>], ["Prüfsumme", <CopyId key="h" value={row.key_hash} label="Prüfsumme kopieren" />],
                ]} />
                <div className="adm-actions" style={{ padding: "12px 0 6px" }}><Button busy={busy === row.key_hash} disabled={Boolean(busy)} onClick={() => void runOne(row, row.revoked ? "unrevoke" : "revoke")}>{row.revoked ? "Sperre aufheben" : "Sperren"}</Button><Button tone="danger" disabled={Boolean(busy)} onClick={() => void runOne(row, "delete")}>Löschen</Button></div>
              </details>
            </li>;
          })}</ul>}
        </Section>
        <Pager page={current} pages={pages} onPage={setPage} />
        {minting && <MintDialog pepper={pepper} onClose={() => setMinting(false)} onCreated={() => void resource.reload()} />}
      </>;
    }}</Loaded>
  </>;
}

function MintDialog({ pepper, onClose, onCreated }: { pepper: boolean; onClose: () => void; onCreated: () => void }) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const [days, setDays] = useState("30");
  const [count, setCount] = useState("1");
  const [recipient, setRecipient] = useState("");
  const [note, setNote] = useState("");
  const [fresh, setFresh] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const duration = Number(days), amount = Number(count);
  const errors = {
    days: !/^\d+$/.test(days) || duration > 3650 ? "0 (unbegrenzt) bis 3650 Tage." : "",
    count: !/^\d+$/.test(count) || amount < 1 || amount > 25 ? "1 bis 25 Keys." : amount > 1 && recipient ? "An eine Person geht immer nur ein Key." : "",
    recipient: recipient && !/^\d{15,25}$/.test(recipient) ? "Eine Discord-ID hat 15 bis 25 Ziffern." : "",
  };
  const close = async () => {
    if (busy) return;
    if (fresh.length && !copied && !await confirm({ title: "Keys notiert?", message: "Die Keys lassen sich später nicht mehr anzeigen.", confirmLabel: "Schließen", destructive: true })) return;
    onClose();
  };
  const mint = () => run("mint", async () => {
    const made: string[] = [];
    setProblem("");
    try {
      for (let index = 0; index < amount; index += 1) {
        const res = await api.createPremiumKey({ days: duration, user_id: recipient || undefined, note: note.trim() || undefined });
        made.push(res.key);
        if (res.delivery === "sent") toast.success(res.result); else if (res.delivery && res.delivery !== "none") toast.warning(res.result);
      }
    } catch (error) { setProblem(errorText(error)); throw error; } finally {
      // Auch bei einem Abbruch dürfen schon erstellte Keys nicht verloren gehen.
      if (made.length) { setFresh((old) => [...old, ...made]); setCopied(false); onCreated(); }
    }
  });
  return (
    <Dialog title={fresh.length ? "Keys jetzt notieren" : "Key erstellen"} busy={Boolean(busy)} onClose={() => void close()} footer={fresh.length
      ? <><Button onClick={async () => { if (await copyText(fresh.join("\n"))) setCopied(true); }}>Alle kopieren</Button><Button tone="primary" onClick={() => void close()}>Fertig</Button></>
      : <><Button disabled={Boolean(busy)} onClick={() => void close()}>Abbrechen</Button><Button tone="primary" busy={Boolean(busy)} disabled={!pepper || Object.values(errors).some(Boolean)} onClick={() => void mint()}>Erstellen</Button></>}>
      <div className="adm-form">
        {problem && <Notice tone="bad">{problem}</Notice>}
        {fresh.length > 0 ? <><p>Gespeichert wird nur eine Prüfsumme. Nach dem Schließen sind die Keys nicht mehr lesbar.</p><ul className="adm-rows">{fresh.map((key) => <li key={key} style={{ padding: "6px 0" }}><CopyId value={key} label="Key kopieren" /></li>)}</ul></> : <>
          {!pepper && <Notice tone="warn">Auf dem Host fehlt PREMIUM_KEY_PEPPER. Ohne ihn lassen sich keine Keys erstellen.</Notice>}
          <Field label="Laufzeit in Tagen" hint="0 bedeutet unbegrenzt." error={errors.days}><Input data-initial-focus inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} /></Field>
          <div className="adm-pick" role="radiogroup" aria-label="Häufige Laufzeiten">{[["30", "30 Tage"], ["90", "90 Tage"], ["365", "1 Jahr"], ["0", "Unbegrenzt"]].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={days === value} onClick={() => setDays(value)}>{label}</button>)}</div>
          <Field label="Anzahl" error={errors.count}><Input inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Direkt an Discord-ID schicken" optional hint="Der Bot sendet den Key als Direktnachricht." error={errors.recipient}><Input inputMode="numeric" autoComplete="off" value={recipient} onChange={(event) => setRecipient(event.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Notiz" optional><Input value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </>}
      </div>
    </Dialog>
  );
}
