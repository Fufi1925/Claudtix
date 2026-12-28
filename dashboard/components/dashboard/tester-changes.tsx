"use client";

import React from "react";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { changeHref, testerDate, type ChangeEntry } from "@/lib/tester";
import { copyText, IconButton, Status } from "./admin-ui";

/** Änderungen mit Datum, Titel und kurzer Erklärung. Der Titel führt zum vollständigen Bericht. */
export function ChangeTimeline({ entries }: { entries: ChangeEntry[] }) {
  const locale = useWebsiteLocale();
  return (
    <ol className="adm-changes" aria-label="Änderungen">{entries.map((entry) => (
      <li key={entry.id}>
        <div><time dateTime={new Date(entry.at * 1000).toISOString()}>{testerDate(entry.at, locale)}</time><br /><small>{entry.kind_label}{entry.scope && ` · ${entry.scope}`}</small></div>
        <div>
          <Link href={changeHref(entry.id)}>{entry.summary}</Link>
          {entry.detail && <p>{entry.detail}</p>}
          {entry.breaking && <Status tone="warn">Umstellung beachten</Status>}
        </div>
        <IconButton icon={Link2} label="Link kopieren" onClick={() => void copyText(new URL(changeHref(entry.id), window.location.origin).href, "Link kopiert")} />
      </li>
    ))}</ol>
  );
}
