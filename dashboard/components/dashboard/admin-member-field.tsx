"use client";

/** Mitglied eines Servers finden: Name eintippen und wählen oder eine ID einfügen. */

import React, { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { Avatar, IconButton } from "./admin-ui";

type Member = { id: string; name?: string; display_name?: string; username?: string; avatar?: string | null };
export const validDiscordId = (value: string) => /^\d{15,22}$/.test(value.trim());
const nameOf = (member: Member) => member.display_name || member.name || member.username || member.id;

export function MemberField({ guildId, value, onChange, label = "Mitglied", hint }: {
  guildId?: string; value: string; onChange: (id: string) => void; label?: string; hint?: string;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Member | null>(null);
  const [results, setResults] = useState<Member[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => { if (!value) { setPicked(null); setQuery(""); } }, [value]);
  useEffect(() => {
    const text = query.trim();
    if (!guildId || !open || text.length < 2 || /^\d+$/.test(text)) { setResults([]); setState("idle"); return; }
    let active = true;
    setState("busy");
    const timer = window.setTimeout(() => {
      api.searchMembers(guildId, text)
        .then((data: any) => { if (active) { setResults((data?.members || []).slice(0, 12)); setCursor(0); setState("idle"); } })
        .catch(() => { if (active) { setResults([]); setState("failed"); } });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [guildId, open, query]);
  const choose = (member: Member) => { setPicked(member); setQuery(nameOf(member)); setOpen(false); onChange(String(member.id)); };
  const text = query.trim();
  const show = open && !picked && text.length >= 2 && !/^\d+$/.test(text);
  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      <div ref={anchor} className="adm-search">
        {picked ? <span style={{ paddingLeft: 9 }}><Avatar src={picked.avatar} name={nameOf(picked)} size={26} /></span> : null}
        <input id={id} role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off"
          aria-describedby={`${id}-hint`} aria-activedescendant={show && results.length ? `${id}-${cursor}` : undefined}
          style={{ paddingLeft: 12 }} value={query} placeholder="Name oder Nutzer-ID" onFocus={() => setOpen(true)}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next); setPicked(null); setOpen(true);
            onChange(validDiscordId(next) ? next.trim() : "");
          }}
          onKeyDown={(event) => {
            if (!show || !results.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setCursor((cursor + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length); }
            if (event.key === "Enter") { event.preventDefault(); choose(results[cursor]); }
          }} />
        {query && <IconButton icon={X} label="Auswahl löschen" onClick={() => { setPicked(null); setQuery(""); onChange(""); }} />}
      </div>
      <p id={`${id}-hint`}>{picked ? `ID ${picked.id}` : text && /^\d+$/.test(text) && !value ? "Eine Nutzer-ID hat 15 bis 22 Ziffern." : hint || "Tippe mindestens zwei Zeichen oder füge eine ID ein."}</p>
      <PopoverLayer anchor={anchor} open={show} onClose={() => setOpen(false)} minHeight={0} maxHeight={320} className="adm-popover">
        <div id={`${id}-list`} role="listbox" aria-label="Gefundene Mitglieder" className="adm-popover-scroll">
          {results.map((member, index) => (
            <button key={member.id} id={`${id}-${index}`} type="button" role="option" aria-selected={index === cursor} className="adm-menu-item"
              onPointerMove={() => setCursor(index)} onClick={() => choose(member)} style={index === cursor ? { background: "var(--adm-press)" } : undefined}>
              <Avatar src={member.avatar} name={nameOf(member)} size={26} /><span data-no-translate>{nameOf(member)}</span><small data-no-translate>{member.id}</small>
            </button>
          ))}
          {!results.length && <p className="adm-popover-empty" role="status">{state === "busy" ? "Suche läuft …" : state === "failed" ? "Die Suche hat nicht geantwortet. Füge die ID direkt ein." : "Kein Mitglied gefunden."}</p>}
        </div>
      </PopoverLayer>
    </div>
  );
}
