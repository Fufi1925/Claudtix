"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { LEGAL_OVERVIEW_PATH, legalHref } from "@/lib/legal-content/paths";
import type { LegalLanguage } from "@/lib/legal-content/types";
import { LegalSearch } from "./legal-search";

export type NavigationEntry = { path: string; name: string };
export type NavigationSection = { id: string; title: string };
type Props = { language: LegalLanguage; current: string; documents: NavigationEntry[]; sections: NavigationSection[]; numbered?: boolean };

/** The last heading that passed the reading line. At the very end it is always the last one. */
function useCurrentSection(sections: NavigationSection[]): string {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = Math.min(window.innerHeight * .32, 260);
      let next = sections[0]?.id ?? "";
      for (const { id } of sections) {
        const box = document.getElementById(id)?.getBoundingClientRect();
        if (box && box.top <= line) next = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) next = sections.at(-1)?.id ?? next;
      setActive(next);
    };
    const request = () => { frame ||= requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", request); window.removeEventListener("resize", request); };
  }, [sections]);
  return active;
}

function Lists({ language, current, documents, sections, numbered, active, onNavigate }: Props & { active: string; onNavigate?: () => void }) {
  const de = language === "de";
  const list = useRef<HTMLOListElement>(null);
  // Keep the highlighted entry visible in a long contents list without moving the page.
  useEffect(() => {
    const entry = list.current?.querySelector<HTMLElement>("[aria-current]");
    const box = list.current?.closest<HTMLElement>("[data-legal-scroll]");
    if (!entry || !box || box.scrollHeight <= box.clientHeight) return;
    const a = entry.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top + 40) box.scrollTop -= b.top + 40 - a.top;
    else if (a.bottom > b.bottom - 40) box.scrollTop += a.bottom - b.bottom + 40;
  }, [active]);
  return <>
    <nav className="lg-documents" aria-label={de ? "Rechtliche Dokumente" : "Legal documents"}>
      <ul>
        <li><Link href={legalHref(LEGAL_OVERVIEW_PATH, language)} onClick={onNavigate}>{de ? "Übersicht" : "Overview"}</Link></li>
        {documents.map((entry) => <li key={entry.path}>
          <Link href={legalHref(entry.path, language)} aria-current={entry.path === current ? "page" : undefined} onClick={onNavigate}>{entry.name}</Link>
        </li>)}
      </ul>
    </nav>
    <nav className="lg-contents" aria-label={de ? "Auf dieser Seite" : "On this page"}>
      <h2>{de ? "Auf dieser Seite" : "On this page"}</h2>
      <ol ref={list}>
        {sections.map((section, index) => <li key={section.id}>
          <a href={`#${section.id}`} aria-current={section.id === active ? "location" : undefined} onClick={onNavigate}>
            {numbered && <span aria-hidden="true">{index + 1}</span>}{section.title}
          </a>
        </li>)}
      </ol>
    </nav>
  </>;
}

/** Wide windows: a rail beside the text. */
export function LegalRail(props: Props) {
  const active = useCurrentSection(props.sections);
  const [searching, setSearching] = useState(false);
  return (
    <aside className="lg-rail" data-legal-scroll data-searching={searching || undefined}>
      <LegalSearch language={props.language} onActive={setSearching} />
      {!searching && <Lists {...props} active={active} />}
    </aside>
  );
}

/** Phones and tablets: one bar that names the current section and opens a sheet. */
export function LegalSheet(props: Props) {
  const { language, sections } = props;
  const de = language === "de";
  const active = useCurrentSection(sections);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const close = useCallback(() => dialog.current?.close(), []);
  const position = Math.max(0, sections.findIndex((section) => section.id === active));

  useEffect(() => {
    // The rail replaces the sheet when the window becomes wide.
    const wide = window.matchMedia("(min-width: 1024px)");
    const leave = () => { if (wide.matches) dialog.current?.close(); };
    wide.addEventListener("change", leave);
    return () => wide.removeEventListener("change", leave);
  }, []);

  return <>
    <div className="lg-bar">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <span className="lg-bar-count">{position + 1}/{sections.length}</span>
        <span className="lg-bar-title"><span className="lg-sr">{de ? "Inhalt öffnen. Aktueller Abschnitt: " : "Open contents. Current section: "}</span>{sections[position]?.title}</span>
        <ChevronDown size={18} aria-hidden />
      </button>
    </div>
    <dialog ref={dialog} className="lg-sheet" aria-label={de ? "Inhalt und Dokumente" : "Contents and documents"} onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="lg-sheet-panel">
        <header>
          <h2>{de ? "Inhalt" : "Contents"}</h2>
          <button type="button" onClick={close} aria-label={de ? "Schließen" : "Close"}><X size={20} aria-hidden /></button>
        </header>
        <div className="lg-sheet-body" data-legal-scroll>
          {open && <>
            <LegalSearch language={language} onActive={setSearching} onNavigate={close} />
            {!searching && <Lists {...props} active={active} onNavigate={close} />}
          </>}
        </div>
      </div>
    </dialog>
  </>;
}
