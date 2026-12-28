"use client";

/** Eigene Bots: je Freigabe ein Nutzer und ein Server. Die Einrichtung selbst liegt im Server-Dashboard. */

import React, { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { CustomBotStatus } from "@/lib/custom-bot";
import { startVisiblePolling } from "@/lib/visible-polling";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, CopyId, Empty, Field, IconButton, Input, Loaded, Row, Rows, Section, Split, Status, useAction, useResource, type Tone } from "./admin-ui";

export { CustomBotPanel } from "./custom-bot-setup";

const validId = (value: string) => /^[1-9][0-9]{16,19}$/.test(value);

export function CustomBotAdmin() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => (await api.getCustomBotGrants()).entries, []);
  const resource = useResource(load);
  const { reload } = resource;
  const { busy, run } = useAction();
  const [userId, setUserId] = useState("");
  const [guildId, setGuildId] = useState("");
  useEffect(() => {
    let first = true;
    return startVisiblePolling(async () => { if (first) { first = false; return; } if (!await reload()) throw new Error("unavailable"); }, 15000);
  }, [reload]);
  const labels: Record<string, [string, Tone]> = {
    main: [t("Hauptbot aktiv", "Main bot active"), "idle"], starting: [t("Startet", "Starting"), "info"], switching: [t("Wechsel läuft", "Switching"), "info"],
    active: [t("Aktiv", "Active"), "ok"], error: [t("Nicht erreichbar", "Unavailable"), "bad"],
  };
  const report = (entry: CustomBotStatus): { moved?: number; failed?: number } => { try { return JSON.parse(entry.panel_report || "{}"); } catch { return {}; } };
  const digits = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => set(event.target.value.replace(/\D/g, ""));
  return (
    <div data-no-translate>
      <Split ratio="main">
        <Section title={t("Freigaben", "Grants")} flush>
          <Loaded resource={resource} rows={3}>{(entries: CustomBotStatus[]) => !entries.length ? <Empty title={t("Noch keine Freigabe", "No grant yet")} /> : <Rows>{entries.map((entry) => {
            const [label, tone] = labels[entry.status || "main"] || [entry.status, "idle" as Tone], moved = report(entry);
            return <Row key={entry.guild_id} title={entry.bot_name || t("Noch kein Bot verbunden", "No bot connected yet")}
              meta={<>{t("Server", "Server")} <CopyId value={String(entry.guild_id)} /><br />{t("Nutzer", "User")} <CopyId value={String(entry.user_id)} />
                {moved.moved !== undefined && <><br />{t("Panels übertragen", "Panels moved")}: {moved.moved}{moved.failed ? ` · ${t("zu prüfen", "to check")}: ${moved.failed}` : ""}</>}</>}
              trailing={<><Status tone={tone}>{label}</Status><IconButton icon={Trash2} tone="danger" label={t("Freigabe entfernen", "Revoke grant")} busy={busy === entry.guild_id} disabled={Boolean(busy)} onClick={async () => {
                if (await confirm({ title: { de: "Freigabe entfernen?", en: "Revoke grant?" }, message: { de: "Der gespeicherte Token wird gelöscht und der Hauptbot übernimmt den Server.", en: "The stored token is deleted and the main bot takes over the server." }, confirmLabel: { de: "Entfernen", en: "Revoke" }, destructive: true })
                  && await run(String(entry.guild_id), () => api.revokeCustomBot(entry.guild_id!), t("Freigabe entfernt.", "Grant revoked."))) await reload();
              }} /></>}>
              {entry.status === "error" && <p className="adm-small adm-muted">{t("Der Hauptbot hat übernommen. Zu prüfen sind Token, die drei Privileged Gateway Intents und die Bot-Rolle.", "The main bot has taken over. Check the token, the three Privileged Gateway Intents and the bot role.")}</p>}
            </Row>;
          })}</Rows>}</Loaded>
        </Section>
        <Section title={t("Freischalten", "Grant access")} hint={t("Der Hauptbot bleibt auf dem Server. Der Nutzer braucht dort „Server verwalten“.", "The main bot stays on the server. The user needs Manage Server there.")}>
          <form className="adm-form" onSubmit={async (event) => {
            event.preventDefault();
            if (await run("grant", () => api.grantCustomBot(userId, guildId), t("Nutzer und Server freigeschaltet.", "User and server approved."))) { setUserId(""); setGuildId(""); await reload(); }
          }}>
            <Field label={t("Nutzer-ID", "User ID")} error={userId && !validId(userId) && t("17 bis 20 Ziffern", "17 to 20 digits")}><Input value={userId} inputMode="numeric" maxLength={20} onChange={digits(setUserId)} /></Field>
            <Field label={t("Server-ID", "Server ID")} error={guildId && !validId(guildId) && t("17 bis 20 Ziffern", "17 to 20 digits")}><Input value={guildId} inputMode="numeric" maxLength={20} onChange={digits(setGuildId)} /></Field>
            <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === "grant"} disabled={!validId(userId) || !validId(guildId) || Boolean(busy)}>{t("Freischalten", "Grant access")}</Button></div>
          </form>
        </Section>
      </Split>
    </div>
  );
}
