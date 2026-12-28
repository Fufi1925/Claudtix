"use client";

/** Sechsstellige Codes für Aktionen. Ein Code gilt für eine begrenzte Zahl von Einlösungen. */

import React, { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { date, dateTime, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Empty, Field, Input, Loaded, Notice, Section, Select, Split, Status, Row, Rows, useAction, useResource } from "./admin-ui";

type Use = { id: number; user_name: string; guild_name: string; expires_at: number; revoked: boolean | number };
type Code = { code: string; premium_days: number; max_uses: number; uses: number; redeem_until: number; revoked: boolean | number; redemptions?: Use[] };
const HOURS = [["1", "1 Stunde"], ["6", "6 Stunden"], ["24", "24 Stunden"], ["72", "3 Tage"], ["168", "7 Tage"], ["720", "30 Tage"]] as const;
const between = (value: string, max: number) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max;

export function PremiumCodes() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => ((await api.listPremiumCodes())?.codes || []) as Code[], []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [days, setDays] = useState("7");
  const [uses, setUses] = useState("1");
  const [validHours, setValidHours] = useState("24");
  const [fresh, setFresh] = useState("");
  const now = Date.now() / 1000;
  const state = (code: Code) => code.revoked ? "Deaktiviert" : code.redeem_until <= now ? "Abgelaufen" : code.uses >= code.max_uses ? "Aufgebraucht" : "Offen";
  const revokeCode = async (code: Code) => {
    if (!await confirm({ title: "Code deaktivieren?", message: `${code.code} lässt sich danach nicht mehr einlösen. Schon eingelöstes Premium bleibt bestehen.`, confirmLabel: "Deaktivieren", destructive: true })) return;
    if (await run(code.code, () => api.revokePremiumCode(code.code), "Code deaktiviert.")) await resource.reload();
  };
  const revokeUse = async (use: Use) => {
    if (!await confirm({ title: "Premium einziehen?", message: `${use.guild_name} verliert das Premium aus diesem Code sofort.`, confirmLabel: "Einziehen", destructive: true })) return;
    if (await run(`use-${use.id}`, () => api.revokePremiumCodeRedemption(use.id), "Premium eingezogen.")) await resource.reload();
  };
  const daysOk = between(days, 3650), usesOk = between(uses, 1000);
  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Codes aktualisieren" />
    <Split ratio="main">
      <div className="adm-stack"><Loaded resource={resource} rows={5}>{(codes) => !codes.length ? <Section><Empty title="Noch kein Code erstellt" /></Section> : <Section flush><Rows label="Premium-Codes">{codes.map((code) => (
        <Row key={code.code} title={<CopyId value={code.code} label="Code kopieren" />} muted={state(code) !== "Offen"}
          meta={`${code.premium_days} Tage Premium · ${code.uses} von ${code.max_uses} eingelöst · einlösbar bis ${dateTime(code.redeem_until)}`}
          trailing={<><Status tone={state(code) === "Offen" ? "ok" : "idle"}>{state(code)}</Status>{state(code) === "Offen" && <Button disabled={Boolean(busy)} busy={busy === code.code} onClick={() => void revokeCode(code)}>Deaktivieren</Button>}</>}>
          {Boolean(code.redemptions?.length) && <details><summary>{number(code.redemptions!.length)} Einlösungen</summary><Rows label={`Einlösungen von ${code.code}`}>{code.redemptions!.map((use) => (
            <Row key={use.id} title={<span data-no-translate>{use.user_name}</span>} meta={<><span data-no-translate>{use.guild_name}</span> · bis {date(use.expires_at)}</>}
              trailing={use.revoked ? <Status tone="bad">Eingezogen</Status> : <Button tone="danger" disabled={Boolean(busy)} busy={busy === `use-${use.id}`} onClick={() => void revokeUse(use)}>Einziehen</Button>} />
          ))}</Rows></details>}
        </Row>
      ))}</Rows></Section>}</Loaded></div>
      <Section title="Code erstellen">
        <form className="adm-form" onSubmit={async (event) => {
          event.preventDefault();
          if (!daysOk || !usesOk) return;
          if (await run("create", async () => setFresh((await api.createPremiumCode({ premium_days: Number(days), max_uses: Number(uses), valid_hours: Number(validHours) })).code.code), "Code erstellt.")) await resource.reload();
        }}>
          {fresh && <Notice tone="ok" title="Neuer Code"><p className="adm-big-code"><CopyId value={fresh} label="Code kopieren" /></p></Notice>}
          <Field label="Premium in Tagen" error={!daysOk && "1 bis 3650 Tage."}><Input inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Einlösungen" hint="So viele Konten können den Code verwenden." error={!usesOk && "1 bis 1000 Einlösungen."}><Input inputMode="numeric" value={uses} onChange={(event) => setUses(event.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Einlösbar für"><Select value={validHours} onChange={setValidHours} options={HOURS.map(([value, label]) => ({ value, label }))} /></Field>
          <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === "create"} disabled={!daysOk || !usesOk || Boolean(busy)}>Code erstellen</Button></div>
        </form>
      </Section>
    </Split>
  </>;
}
