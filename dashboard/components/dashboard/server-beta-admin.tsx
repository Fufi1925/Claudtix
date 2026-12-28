"use client";

/** Server für Beta-Funktionen freischalten. Die Freigabe allein vergibt kein Premium. */

import React, { useCallback, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import type { BetaServers } from "@/lib/case-menu";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Empty, Facts, Field, IconButton, Input, Loaded, Row, Rows, Section, Split, Status, useAction, useResource } from "./admin-ui";

export function ServerBetaAdmin() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const confirm = useDashboardConfirmation();
  const load = useCallback(async (): Promise<BetaServers> => {
    try { return await api.betaServers(); }
    catch (error) {
      if ((error as { status?: number }).status === 404) throw new Error(language === "de" ? "Der Hauptbot kennt die Beta-Freigabe noch nicht. Aktualisiere zuerst seine Startdatei." : "The main bot does not support Beta approval yet. Update its starter first.");
      throw error;
    }
  }, [language]);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [id, setId] = useState("");
  const valid = /^[1-9][0-9]{16,19}$/.test(id) && BigInt(id) <= BigInt("9223372036854775807");
  const change = (guildId: string, approved: boolean) => run(guildId, async () => resource.setData(await api.approveBetaServer(guildId, approved)), approved ? t("Server freigeschaltet.", "Server approved.") : t("Freigabe entzogen.", "Approval revoked."));
  return (
    <div data-no-translate>
      <Split ratio="main">
        <Section title={t("Freigeschaltete Server", "Approved servers")} flush>
          <Loaded resource={resource} rows={4}>{(data) => !data.servers.length ? <Empty title={t("Noch kein Server freigeschaltet", "No server approved yet")} /> : <Rows>{data.servers.map((server) => (
            <Row key={server.guild_id} title={server.name || t("Server noch nicht verbunden", "Server not connected yet")} meta={<CopyId value={server.guild_id} />}
              trailing={<><Status tone={server.premium ? "ok" : "warn"}>{server.premium ? t("Beta aktiv", "Beta active") : t("Wartet auf Premium", "Awaiting Premium")}</Status>
                <IconButton icon={X} label={t("Freigabe entziehen", "Revoke approval")} busy={busy === server.guild_id} disabled={Boolean(busy)} onClick={async () => {
                  if (await confirm({ title: { de: "Beta-Freigabe entziehen?", en: "Revoke Beta approval?" }, message: { de: `${server.name || server.guild_id} verliert den Zugang zu Beta-Funktionen.`, en: `${server.name || server.guild_id} loses access to Beta features.` }, confirmLabel: { de: "Entziehen", en: "Revoke" }, destructive: true })) await change(server.guild_id, false);
                }} /></>} />
          ))}</Rows>}</Loaded>
        </Section>
        <div className="adm-stack">
          <Section title={t("Server freischalten", "Approve a server")}>
            <form className="adm-form" onSubmit={(event) => { event.preventDefault(); void change(id, true).then((ok) => { if (ok) setId(""); }); }}>
              <Field label={t("Server-ID", "Server ID")} hint={t("Beta-Funktionen öffnen sich erst zusammen mit aktivem Server-Premium.", "Beta features only unlock alongside active server Premium.")}><Input value={id} inputMode="numeric" maxLength={20} onChange={(event) => setId(event.target.value.replace(/\D/g, ""))} /></Field>
              <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === id && Boolean(id)} disabled={!valid || Boolean(busy)}>{t("Freischalten", "Approve")}</Button></div>
            </form>
          </Section>
          <Section title={t("Aktuell in der Beta", "Currently in Beta")}>
            <Facts items={[[t("Case-Menü", "Case menu"), t("Kicks und Bans aus Spiel-Logs für Notruf Hamburg", "Kicks and bans from game logs for Notruf Hamburg")], [t("Voraussetzung", "Requires"), t("Server-Premium und RP-Assistent mit Logquelle", "Server Premium and RP assistant with a log source")]]} />
          </Section>
        </div>
      </Split>
    </div>
  );
}
