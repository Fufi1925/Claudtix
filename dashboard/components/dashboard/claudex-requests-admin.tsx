"use client";

/** Anfragen nach zusätzlichen KI-Credits. Jede wird genau einmal entschieden. */

import React, { useCallback, useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import type { CreditRequest } from "@/lib/claudex";
import { date, number } from "@/lib/admin-format";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { DashboardReloadAction } from "./dashboard-page-header";
import { ClaudexDiagnosticsAdmin } from "./claudex-diagnostics-admin";
import { Button, CopyId, Empty, Facts, Field, Input, Loaded, Row, Rows, Section, Split, Status, useAction, useResource } from "./admin-ui";

type Decide = (id: string, approve: boolean, amount: number, note: string) => Promise<unknown>;

export function ClaudexRequestsAdmin() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const load = useCallback(async () => (await api.claudexRequests()).requests, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const decide: Decide = (id, approve, amount, note) => run(id, async () => resource.setData((await api.decideClaudex(id, approve, amount, note)).requests), approve ? t("Credits gutgeschrieben.", "Credits granted.") : t("Anfrage abgelehnt.", "Request declined."));
  return (
    <Split ratio="main">
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <div className="adm-stack" data-no-translate>
        <Loaded resource={resource} rows={4}>{(requests) => {
          const pending = requests.filter((item) => item.status === "pending"), done = requests.filter((item) => item.status !== "pending");
          return <>
            <Section title={t("Offene Anfragen", "Pending requests")} surface={false}>
              {!pending.length ? <div className="adm-surface"><Empty title={t("Keine offene Anfrage", "No pending request")} /></div> : <div className="adm-form">{pending.map((item) => <CreditReview key={item.id} item={item} busy={busy} decide={decide} />)}</div>}
            </Section>
            {done.length > 0 && <Section title={t("Entschieden", "Decided")} flush><Rows>{done.map((item) => <Row key={item.id} title={item.guild_name} meta={<><CopyId value={String(item.guild_id)} /> · {item.grant_month}{item.note && <><br />{item.note}</>}</>}
              trailing={<Status tone={item.status === "approved" ? "ok" : "idle"}>{item.status === "approved" ? <>{number(item.granted)} Credits</> : t("Abgelehnt", "Declined")}</Status>} />)}</Rows></Section>}
          </>;
        }}</Loaded>
      </div>
      <div className="adm-stack">
        <ClaudexDiagnosticsAdmin />
        <Section title={t("Kontingent je Server", "Allowance per server")}><div data-no-translate>
          <Facts items={[[t("Pro Tag", "Per day"), t("400 Antworten", "400 answers")], [t("Pro Monat", "Per month"), t("12.000 Antworten", "12,000 answers")]]} />
          <p className="adm-small adm-muted" style={{ marginTop: 10 }}>{t("Eine Freigabe erhöht beide Grenzen um denselben Betrag und verfällt zum nächsten UTC-Monat.", "A grant raises both limits by the same amount and expires at the next UTC month.")}</p>
        </div></Section>
      </div>
    </Split>
  );
}

function CreditReview({ item, busy, decide }: { item: CreditRequest; busy: string | null; decide: Decide }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [amount, setAmount] = useState(String(item.requested));
  const [note, setNote] = useState("");
  const credits = Number(amount), valid = Number.isInteger(credits) && credits >= 1 && credits <= 100000;
  return (
    <article className="adm-surface">
      <h3 style={{ fontWeight: 600, fontSize: 16 }}>{item.guild_name}</h3>
      <p className="adm-small adm-muted"><CopyId value={String(item.guild_id)} /> · {item.requester} · {date(item.created_at)}</p>
      <Facts items={[[t("Gewünscht", "Requested"), `${number(item.requested)} Credits`], [t("Warum", "Why"), <span key="r" className="adm-prose">{item.reason}</span>], ["Feedback", <span key="f" className="adm-prose">{item.feedback}</span>]]} />
      <form className="adm-form" style={{ marginTop: 14 }} onSubmit={(event) => { event.preventDefault(); if (valid) void decide(item.id, true, credits, note.trim()); }}>
        <div className="adm-target">
          <Field label={t("Credits vergeben", "Credits to grant")} error={!valid && t("1 bis 100.000", "1 to 100,000")}><Input type="number" min={1} max={100000} value={amount} disabled={Boolean(busy)} onChange={(event) => setAmount(event.target.value)} /></Field>
          <Field label={t("Nachricht an den Server", "Note to the server")}><Input maxLength={1000} value={note} disabled={Boolean(busy)} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
        <div className="adm-form-end">
          <Button disabled={Boolean(busy)} onClick={() => void decide(item.id, false, 0, note.trim())}>{t("Ablehnen", "Decline")}</Button>
          <Button type="submit" tone="primary" icon={Check} busy={busy === item.id} disabled={!valid || Boolean(busy)}>{t("Gutschreiben", "Grant")}</Button>
        </div>
      </form>
    </article>
  );
}
