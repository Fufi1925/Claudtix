import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { BROWSER_STORAGE } from "@/lib/browser-storage";
import { COOKIES, type CookieGruppe } from "@/lib/cookie-consent";
import { pick, type LegalBlock, type LegalLanguage, type Text } from "@/lib/legal-content/types";

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
/** Pages with one address per language. Everything else keeps the plain path. */
const LOCALIZED = /^\/(imprint|privacy|terms|cookies|legal|docs|features|premium|status)(?=[/#]|$)/;

function href(target: string, language: LegalLanguage): string {
  if (language !== "de" || !LOCALIZED.test(target)) return target;
  const [path, hash] = target.split("#");
  return `${path}?lang=de${hash ? `#${hash}` : ""}`;
}

/** Turns the small inline markup of the content files into elements. */
export function RichText({ text, language }: { text: string; language: LegalLanguage }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    parts.push(text.slice(last, match.index));
    const [whole, bold, code, label, target] = match;
    if (bold) parts.push(<strong>{bold}</strong>);
    else if (code) parts.push(<code>{code}</code>);
    else if (target.startsWith("/")) parts.push(<Link href={href(target, language)}>{label}</Link>);
    else if (target.startsWith("https:")) parts.push(
      <a href={target} target="_blank" rel="noopener noreferrer">{label}<span className="lg-sr"> ({language === "de" ? "öffnet in neuem Tab" : "opens in a new tab"})</span></a>);
    else parts.push(<a href={target}>{label}</a>);
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return <>{parts.map((part, index) => <Fragment key={index}>{part}</Fragment>)}</>;
}

/** A real table. Narrow screens stack each row, so the roles stay explicit. */
function DataTable({ caption, head, rows, variant }: { caption: string; head: string[]; rows: ReactNode[][]; variant?: string }) {
  return (
    <table className="lg-table" role="table" data-variant={variant}>
      <caption>{caption}</caption>
      <thead role="rowgroup"><tr role="row">{head.map((cell) => <th key={cell} role="columnheader" scope="col">{cell}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map((row, index) => <tr role="row" key={index}>
        {row.map((cell, column) => column === 0
          ? <th key={column} role="rowheader" scope="row">{cell}</th>
          : <td key={column} role="cell"><span className="lg-cell-label" aria-hidden="true">{head[column]}</span>{cell}</td>)}
      </tr>)}</tbody>
    </table>
  );
}

const COOKIE_GROUPS: { key: CookieGruppe; title: Text }[] = [
  { key: "immer", title: ["Bei jedem Besuch", "On every visit"] },
  { key: "anmeldung", title: ["Wenn du dich anmeldest", "When you sign in"] },
  { key: "verifizierung", title: ["Wenn du dich auf einem Server verifizierst", "When you verify on a server"] },
  { key: "team", title: ["Nur für Team und Inhaber", "Only for team and owners"] },
];

function StorageInventory({ kind, language }: { kind: "cookies" | "browser"; language: LegalLanguage }) {
  const de = language === "de";
  if (kind === "cookies") return <>
    {COOKIE_GROUPS.map((group) => <DataTable key={group.key} variant="storage" caption={pick(group.title, language)}
      head={de ? ["Name", "Zweck", "Laufzeit"] : ["Name", "Purpose", "Lifetime"]}
      rows={COOKIES.filter((entry) => entry.gruppe === group.key).map((entry) =>
        [<code key="name">{entry.name}</code>, de ? entry.zweck : entry.zweckEn, de ? entry.dauer : entry.dauerEn])} />)}
  </>;
  return <DataTable variant="storage" caption={de ? "Einträge im Browserspeicher" : "Browser storage entries"}
    head={de ? ["Name", "Zweck", "Dauer"] : ["Name", "Purpose", "Duration"]}
    rows={BROWSER_STORAGE.map((entry) => [<code key="name">{entry.key}</code>, pick(entry.purpose, language),
      entry.area === "local" ? (de ? "Dauerhaft" : "Permanent") : "Tab"])} />;
}

export function LegalBlockView({ block, language }: { block: LegalBlock; language: LegalLanguage }) {
  const rich = (text: Text) => <RichText text={pick(text, language)} language={language} />;
  switch (block.type) {
    case "text": return <p>{rich(block.text)}</p>;
    case "note": return <p className="lg-note">{rich(block.text)}</p>;
    case "quote": return <blockquote>{rich(block.text)}</blockquote>;
    case "list": return <ul>{block.items.map((item, index) => <li key={index}>{rich(item)}</li>)}</ul>;
    case "steps": return <ol>{block.items.map((item, index) => <li key={index}>{rich(item)}</li>)}</ol>;
    case "facts": return <dl className="lg-facts">{block.rows.map((row, index) =>
      <div key={index}><dt>{pick(row.label, language)}</dt><dd>{rich(row.value)}</dd></div>)}</dl>;
    case "table": return <DataTable caption={pick(block.caption, language)} head={block.head.map((cell) => pick(cell, language))}
      rows={block.rows.map((row) => row.map(rich))} />;
    case "storage": return <StorageInventory kind={block.kind} language={language} />;
  }
}
