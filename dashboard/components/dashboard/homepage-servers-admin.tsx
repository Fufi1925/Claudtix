"use client";

/** Welche Server die Startseite zeigt und in welcher Reihenfolge. */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { StickySaveBar, useSaveGuard } from "./save-bar";
import { Avatar, Empty, IconButton, Loaded, Row, Rows, SearchField, Section, Split, useAction, useResource } from "./admin-ui";

type Guild = { guild_id: string; name: string; icon: string | null; members: number; selected: boolean };
const LIMIT = 20;

export function HomepageServersAdmin() {
  useWebsiteLocale();
  const load = useCallback(() => api.getHomepageServersAdmin() as Promise<{ guilds: Guild[]; selected: string[] }>, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const saved = useMemo(() => resource.data?.selected || [], [resource.data]);
  useEffect(() => setSelected(saved), [saved]);
  const dirty = selected.join() !== saved.join() ? 1 : 0;
  const guard = useSaveGuard(dirty, "homepage-save-bar");
  const move = (index: number, step: -1 | 1) => setSelected((old) => { const next = [...old]; [next[index], next[index + step]] = [next[index + step], next[index]]; return next; });
  const save = () => run("save", async () => {
    const data = await api.saveHomepageServersAdmin(selected);
    resource.setData((old) => old && { ...old, selected: data.selected || selected });
  }, "Startseite gespeichert.");
  return (
    <Loaded resource={resource} rows={6}>{(data) => {
      const guilds = data.guilds || [], byId = new Map(guilds.map((guild) => [guild.guild_id, guild])), needle = query.trim().toLowerCase();
      const available = guilds.filter((guild) => !selected.includes(guild.guild_id) && (!needle || `${guild.name} ${guild.guild_id}`.toLowerCase().includes(needle)));
      const full = selected.length >= LIMIT;
      return <>
        <Split>
          <Section title={<>Auf der Startseite <span className="adm-muted adm-num">{selected.length} / {LIMIT}</span></>} hint="Öffentlich sichtbar sind Name, Bild und Mitgliederzahl. Der erste Server beginnt den Lauf." flush>
            {!selected.length ? <Empty title="Noch kein Server gewählt">Der Bereich bleibt auf der Startseite ausgeblendet.</Empty> : <ol aria-label="Reihenfolge">{selected.map((id, index) => {
              const guild = byId.get(id);
              return <li key={id} className="adm-order"><b>{index + 1}</b>
                <span className="adm-person"><Avatar square src={guild?.icon} name={guild?.name || "?"} size={34} /><span><b data-no-translate>{guild?.name || id}</b><small>{guild ? <>{number(guild.members)} Mitglieder</> : "Bot ist nicht mehr auf diesem Server"}</small></span></span>
                <span className="adm-actions" style={{ gap: 0, flexWrap: "nowrap" }}>
                  <IconButton icon={ArrowUp} label={`${guild?.name || id} nach oben`} disabled={index === 0} onClick={() => move(index, -1)} />
                  <IconButton icon={ArrowDown} label={`${guild?.name || id} nach unten`} disabled={index === selected.length - 1} onClick={() => move(index, 1)} />
                  <IconButton icon={X} label={`${guild?.name || id} entfernen`} onClick={() => setSelected((old) => old.filter((entry) => entry !== id))} />
                </span></li>;
            })}</ol>}
          </Section>
          <Section title="Weitere Server" hint={full ? `Höchstens ${LIMIT} Server. Entferne zuerst einen.` : undefined} surface={false} actions={<SearchField value={query} onChange={setQuery} placeholder="Name oder ID" />}>
            <div className="adm-surface adm-scroll" data-flush style={{ maxHeight: 620 }}>{!available.length ? <Empty title={needle ? "Kein Server gefunden" : "Alle Server sind ausgewählt"} /> : <Rows label="Verfügbare Server">{available.map((guild) => (
              <Row key={guild.guild_id} lead={<Avatar square src={guild.icon} name={guild.name} size={34} />} title={<span data-no-translate>{guild.name}</span>} meta={<>{number(guild.members)} Mitglieder</>}
                trailing={<IconButton icon={Plus} tone="default" label={`${guild.name} hinzufügen`} disabled={full} onClick={() => setSelected((old) => [...old, guild.guild_id])} />} />
            ))}</Rows>}</div>
          </Section>
        </Split>
        <StickySaveBar id="homepage-save-bar" count={dirty} busy={busy === "save"} shake={guard.shake} onSave={() => void save()} onDiscard={() => setSelected(saved)} />
      </>;
    }}</Loaded>
  );
}
