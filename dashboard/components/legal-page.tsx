import React from "react";
import { SiteNav } from "@/components/site-nav";
import { PublicPageArt, PublicPageHeading } from "@/components/public-page-art";

function anchor(title: string) { return "read-" + title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

/**
 * Shared shell for the standalone public pages (terms, privacy, imprint,
 * team). Keeps the navigation and background identical to the landing page
 * instead of every page repeating the same 40 lines of markup.
 */
export function LegalPage({
  title,
  subtitle,
  icon: Icon,
  updated,
  design = "terms",
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  updated?: string;
  design?: "team" | "profile" | "privacy" | "terms";
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-slate-200 font-sans">

      {/* Dieselbe Leiste wie auf der Startseite.
          Vorher stand hier eine zweite, eigene Fassung -- damit sah
          das Impressum anders aus als die Startseite, und jede
          Aenderung musste an zwei Stellen passieren. */}
      <SiteNav />

      <main className={`public-container ${design === "profile" ? "profile-story" : ""}`} data-page-layout={design}>
        <header className={design === "team" ? "team-hero" : design === "profile" ? "" : "legal-hero"}>
          <div><PublicPageHeading kind={design} title={title} subtitle={subtitle} />
          {updated && (
            <p className="text-[11px] uppercase tracking-widest text-slate-600 font-black mt-6">
              Stand: {updated}
            </p>
          )}</div>
          {design !== "profile" && <PublicPageArt kind={design} />}
        </header>

        {design === "privacy" ? <div className="privacy-reading"><nav className="legal-index" aria-label="Contents">{React.Children.toArray(children).map(child => React.isValidElement<{ title?: string }>(child) && child.props.title ? <a key={child.props.title} href={`#${anchor(child.props.title)}`}>{child.props.title}</a> : null)}</nav><div className="legal-body">{children}</div></div>
          : <div className={design === "team" ? "" : design === "profile" ? "profile-content" : "legal-body terms-reading"}>{children}</div>}
      </main>
    </div>
  );
}

/** One titled block of a legal page. */
export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="legal-section" id={anchor(title)} data-public-reveal>
      <h2>{title}</h2>
      <div className="legal-section-content">
        {children}
      </div>
    </section>
  );
}
