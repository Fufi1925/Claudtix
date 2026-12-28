"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { legalHref } from "@/lib/legal-content/paths";
import type { LegalLanguage } from "@/lib/legal-content/types";
import type { LegalSearchEntry, LegalSearchHit } from "@/lib/legal-content/search";

type Engine = { index: LegalSearchEntry[]; search: typeof import("@/lib/legal-content/search").searchLegal };

/** Searches all documents. The texts load with the first focus, not with the page. */
export function LegalSearch({ language, onActive, onNavigate }: {
  language: LegalLanguage;
  /** Tells the surrounding navigation whether results replace its list. */
  onActive?: (active: boolean) => void;
  onNavigate?: () => void;
}) {
  const de = language === "de";
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const words = useDeferredValue(query);
  const active = query.trim().length > 1;
  useEffect(() => onActive?.(active), [active, onActive]);

  const load = async () => {
    if (engine || loading.current) return;
    loading.current = true;
    try {
      const { legalSearchIndex, searchLegal } = await import("@/lib/legal-content/search");
      setEngine({ index: legalSearchIndex(language), search: searchLegal });
      setFailed(false);
    } catch { setFailed(true); }
    loading.current = false;
  };
  const hits = useMemo(() => engine && words.trim().length > 1 ? engine.search(engine.index, words) : [], [engine, words]);
  const clear = () => { setQuery(""); input.current?.focus(); };
  const status = !active ? "" : failed ? (de ? "Die Suche konnte nicht geladen werden. Tippe weiter, um es erneut zu versuchen." : "Search could not load. Keep typing to try again.")
    : !engine ? (de ? "Suche wird geladen …" : "Loading search …")
    : hits.length ? (de ? `${hits.length} Treffer` : `${hits.length} ${hits.length === 1 ? "result" : "results"}`)
    : (de ? "Kein Treffer. Versuch es mit einem anderen Wort." : "No results. Try a different word.");

  return (
    <search className="lg-search">
      <label className="lg-sr" htmlFor={id}>{de ? "Rechtliche Texte durchsuchen" : "Search legal texts"}</label>
      <div className="lg-search-field">
        <Search size={18} aria-hidden />
        <input ref={input} id={id} type="search" value={query} autoComplete="off" spellCheck={false} enterKeyHint="search" maxLength={80}
          placeholder={de ? "Suchen" : "Search"} onFocus={load}
          onChange={(event) => { setQuery(event.target.value); void load(); }}
          onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); clear(); } }} />
        {query && <button type="button" onClick={clear} aria-label={de ? "Suche leeren" : "Clear search"}><X size={17} aria-hidden /></button>}
      </div>
      <p className="lg-search-status" role="status">{status}</p>
      {active && hits.length > 0 && <ul className="lg-results">
        {hits.map((hit) => <li key={`${hit.slug}-${hit.id}`}>
          <Link href={legalHref(hit.path, language, hit.id)} onClick={() => { setQuery(""); onNavigate?.(); }}>
            <strong>{hit.title}</strong><small>{hit.document}</small><Excerpt hit={hit} />
          </Link>
        </li>)}
      </ul>}
    </search>
  );
}

function Excerpt({ hit }: { hit: LegalSearchHit }) {
  if (!hit.match) return <span>{hit.excerpt}</span>;
  const [from, to] = hit.match;
  return <span>{hit.excerpt.slice(0, from)}<mark>{hit.excerpt.slice(from, to)}</mark>{hit.excerpt.slice(to)}</span>;
}
