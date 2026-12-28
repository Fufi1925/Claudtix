"use client";

/**
 * Bots, die der Anti-Nuke nicht angreift. Die Liste gilt für alle Server:
 * Dürfte jeder Inhaber sie ändern, ließe sich der Schutz mit einem eigenen
 * Zweitbot umgehen. Eingebaute Einträge lassen sich deshalb nicht entfernen.
 */

import React, { useCallback, useState } from "react";
import { Lock, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Avatar, Button, CopyId, Empty, Field, IconButton, Input, Loaded, Row, Rows, SearchField, Section, Split, Status, useAction, useResource } from "./admin-ui";

interface TrustedBot {
  id: string; name: string; avatar: string | null; known: boolean;
  /** builtin = fest eingebaut, env = Host-Variable, manual = hier */
  source: "builtin" | "env" | "manual";
  label: string; note: string; added_by: string; added_at: number;
}

export function TrustedBotsPanel() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const answer = await api.trustedBots() as any;
    return { bots: (answer?.bots || []) as TrustedBot[], variable: String(answer?.env_name || "TRUSTED_BOTS") };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [id, setId] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const accept = (answer: any) => resource.setData((old) => old && { ...old, bots: answer?.bots || [] });
  const remove = async (eintrag: TrustedBot) => {
    if (!await confirm({
      title: "Bot nicht mehr schützen?", confirmLabel: "Entfernen", destructive: true,
      message: `${eintrag.name || eintrag.id} wird danach wie jeder andere Bot behandelt. Legt er viele Kanäle oder Rollen an, bannt ihn der Anti-Nuke.`,
    })) return;
    await run(eintrag.id, async () => accept(await api.removeTrustedBot(eintrag.id)), "Bot entfernt.");
  };
  const valid = /^\d{17,20}$/.test(id);
  return (
    <Loaded resource={resource} rows={6}>{({ bots, variable }) => {
      const shown = bots.filter((eintrag) => `${eintrag.name} ${eintrag.label} ${eintrag.id} ${eintrag.note}`.toLowerCase().includes(query.trim().toLowerCase()));
      const group = (title: string, hint: string, list: TrustedBot[]) => list.length > 0 && <Section title={title} hint={hint} flush><Rows label={title}>{list.map((eintrag) => {
        const fest = eintrag.source !== "manual";
        return <Row key={eintrag.id} lead={<Avatar src={eintrag.avatar} name={eintrag.name || eintrag.label} size={36} />} title={<span data-no-translate>{eintrag.name || eintrag.label || "Unbekannter Bot"}</span>}
          meta={<><CopyId value={eintrag.id} />{eintrag.note && <><br /><span data-no-translate>{eintrag.note}</span></>}{!eintrag.known && <><br />Auf keinem gemeinsamen Server, der Schutz gilt trotzdem.</>}</>}
          trailing={fest ? <Status tone="idle"><Lock size={13} aria-hidden="true" />Fest</Status> : <IconButton icon={Trash2} tone="danger" label={`${eintrag.name || eintrag.id} entfernen`} busy={busy === eintrag.id} disabled={Boolean(busy)} onClick={() => void remove(eintrag)} />} />;
      })}</Rows></Section>;
      return <Split ratio="main">
        <div className="adm-stack">
          {bots.length > 8 && <SearchField value={query} onChange={setQuery} placeholder="Name, ID oder Notiz" />}
          {!shown.length && <Section><Empty title="Kein Bot gefunden" /></Section>}
          {group("Hier eingetragen", "Gilt auf allen Servern. Inhaber sehen die Liste, ändern können sie nur Owner.", shown.filter((eintrag) => eintrag.source === "manual"))}
          {group("Aus der Installation", `Festgelegt in ${variable} und nur dort änderbar.`, shown.filter((eintrag) => eintrag.source === "env"))}
          {group("Eingebaut", "Der Vorlagen-Bot stellt nach einem Angriff Server wieder her. Ohne diesen Eintrag würde er dabei gebannt.", shown.filter((eintrag) => eintrag.source === "builtin"))}
        </div>
        <Section title="Bot hinzufügen">
          <form className="adm-form" onSubmit={async (event) => {
            event.preventDefault();
            if (await run("add", async () => accept(await api.addTrustedBot(id, note.trim())), "Bot wird nicht mehr angegriffen.")) { setId(""); setNote(""); }
          }}>
            <Field label="Bot-ID" hint="In Discord: Rechtsklick auf den Bot, dann ID kopieren." error={id && !valid && "Eine Bot-ID hat 17 bis 20 Ziffern."}><Input inputMode="numeric" autoComplete="off" maxLength={20} value={id} onChange={(event) => setId(event.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Notiz" optional><Input value={note} maxLength={200} placeholder="Zum Beispiel: MEE6" onChange={(event) => setNote(event.target.value)} /></Field>
            <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === "add"} disabled={!valid || Boolean(busy)}>Hinzufügen</Button></div>
          </form>
        </Section>
      </Split>;
    }}</Loaded>
  );
}
