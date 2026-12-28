"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2 } from "lucide-react";
import type { LegalLanguage } from "@/lib/legal-content/types";

/** Copies the address of one section, including the language of the page. */
export function SectionLink({ id, title, href, language }: { id: string; title: string; href: string; language: LegalLanguage }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const de = language === "de";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
      setState("copied");
    } catch {
      // Without clipboard access the address bar still offers the link.
      window.location.hash = id;
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2400);
  };
  return <>
    <button type="button" className="lg-copy" data-state={state} onClick={copy}
      aria-label={de ? `Link zu „${title}“ kopieren` : `Copy link to “${title}”`}>
      {state === "copied" ? <Check size={18} aria-hidden /> : <Link2 size={18} aria-hidden />}
    </button>
    <span className="lg-copy-status" role="status">{state === "copied" ? (de ? "Link kopiert" : "Link copied")
      : state === "failed" ? (de ? "Link steht in der Adresszeile" : "The link is in the address bar") : ""}</span>
  </>;
}
