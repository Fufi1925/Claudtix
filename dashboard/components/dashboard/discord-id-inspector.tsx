"use client";

/**
 * Wer oder was steckt hinter einer Discord-ID? Im Admin-Bereich genügt ein
 * Klick auf eine ID. Freistehende IDs werden dafür automatisch bedienbar;
 * innerhalb einer Zeile oder Taste behält deren eigene Aktion Vorrang.
 */

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import { Avatar, Button, Dialog, Facts, Loaded, Row, Rows, Status, copyText, useResource } from "./admin-ui";

const SNOWFLAKE = /(?<!\d)(\d{17,20})(?!\d)/;
const OWN_ACTION = "a,button,input,textarea,select,option,label,summary,[role=button],[role=option],[data-discord-inspector-ignore],.adm-tip,[data-sonner-toaster]";

type Entity = {
  type: "user" | "server" | "unknown"; id: string; name: string; username?: string; global_name?: string | null; image?: string | null; bot?: boolean;
  created_at?: string | null; member_count?: number; server_count?: number; owner?: { id: string; name: string; image?: string | null };
  servers?: Array<{ id: string; name: string; image?: string | null; member_count?: number; nickname?: string | null; joined_at?: string | null }>;
};

export function DiscordIdInspector() {
  const pathname = usePathname();
  const [entityId, setEntityId] = useState<string | null>(null);
  useEffect(() => { setEntityId(null); }, [pathname]);
  useEffect(() => {
    if (!pathname.startsWith("/dashboard/admin")) return;
    const mark = (root: HTMLElement) => {
      for (const node of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
        if (node.dataset.discordEntityId || node.children.length || node.closest(OWN_ACTION)) continue;
        const text = (node.textContent || "").trim();
        const match = text.length <= 140 ? text.match(SNOWFLAKE) : null;
        if (!match) continue;
        node.dataset.discordEntityId = match[1];
        node.classList.add("adm-inspect");
        node.tabIndex = 0;
        node.setAttribute("role", "button");
        node.setAttribute("aria-label", `Discord-ID ${match[1]} anzeigen`);
      }
    };
    mark(document.body);
    const observer = new MutationObserver((changes) => {
      for (const change of changes) for (const added of Array.from(change.addedNodes)) if (added instanceof HTMLElement) mark(added);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const open = (event: Event) => {
      const id = event.target instanceof Element && event.target.closest<HTMLElement>("[data-discord-entity-id]")?.dataset.discordEntityId;
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      setEntityId(id);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") open(event); };
    document.addEventListener("click", open, true);
    document.addEventListener("keydown", key, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("click", open, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [pathname]);
  return entityId ? <Inspector key={entityId} id={entityId} onClose={() => setEntityId(null)} /> : null;
}

function Inspector({ id, onClose }: { id: string; onClose: () => void }) {
  useWebsiteLocale();
  const load = useCallback(() => api.getDiscordEntity(id) as Promise<Entity>, [id]);
  const resource = useResource(load);
  const date = (value?: string | null) => value ? new Date(value).toLocaleDateString(websiteLocale(), { dateStyle: "medium" }) : "—";
  return (
    <Dialog title="Discord-ID" description={<span data-no-translate>{id}</span>} onClose={onClose}
      footer={<><Button onClick={() => void copyText(id)}>ID kopieren</Button><Button tone="primary" onClick={onClose}>Schließen</Button></>}>
      <div data-discord-inspector-ignore="true"><Loaded resource={resource} rows={3}>{(entity) => entity.type === "unknown" ? <p>Der Bot kennt diese ID nicht. Sie kann zu einer Nachricht, einer Rolle oder einem Kanal gehören.</p> : <>
        <header className="adm-identity">
          <Avatar src={entity.image} name={entity.name} size={52} square={entity.type === "server"} />
          <div><h3 className="adm-identity-name" data-no-translate>{entity.name}</h3><p>{entity.type === "server" ? "Discord-Server" : entity.username ? <span data-no-translate>@{entity.username}</span> : "Discord-Nutzer"}{entity.bot && <Status tone="info">Bot</Status>}</p></div>
        </header>
        <div className="adm-block"><Facts items={[
          ["Erstellt", date(entity.created_at)],
          entity.type === "server" ? ["Mitglieder", number(entity.member_count ?? 0)] : ["Gemeinsame Server", number(entity.server_count ?? 0)],
          ...(entity.owner ? [["Besitzer", <span key="o" data-no-translate>{entity.owner.name} ({entity.owner.id})</span>] as [React.ReactNode, React.ReactNode]] : []),
        ]} /></div>
        {Boolean(entity.servers?.length) && <div className="adm-block"><h3>Server mit CloudTIX</h3><div className="adm-scroll"><Rows label="Server mit CloudTIX">{entity.servers!.map((server) => (
          <Row key={server.id} lead={<Avatar src={server.image} name={server.name} size={32} square />} title={<span data-no-translate>{server.name}</span>}
            meta={<>{server.nickname && <><span data-no-translate>{server.nickname}</span> · </>}{number(server.member_count ?? 0)} Mitglieder</>} />
        ))}</Rows></div></div>}
      </>}</Loaded></div>
    </Dialog>
  );
}
