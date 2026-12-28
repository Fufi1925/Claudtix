import Link from "next/link";
import localFont from "next/font/local";
import { ArrowRight } from "lucide-react";
import { BROWSER_STORAGE } from "@/lib/browser-storage";
import { COOKIES } from "@/lib/cookie-consent";
import { ADDRESS, DISCORD_CONTACT_URL, EMAIL, OPERATOR } from "@/lib/legal";
import { LEGAL_DOCUMENTS, legalDate } from "@/lib/legal-content";
import { legalHref } from "@/lib/legal-content/paths";
import { pick, type LegalDocument, type LegalLanguage } from "@/lib/legal-content/types";
import { websiteOrigin } from "@/lib/website";
import { LegalCloudy } from "./legal-cloudy";
import { LegalRail, LegalSheet } from "./legal-navigation";
import { LegalBlockView, RichText } from "./legal-text";
import { PrintButton } from "./print-button";
import { SectionLink } from "./section-link";
import "./legal.css";

/** next/font adds matching fallback metrics, so the text does not jump while loading. */
export const legalFont = localFont({ src: "../../public/fonts/workspace/geist-variable.ttf", weight: "100 900", display: "swap", variable: "--lg-font" });

/** The provider's address is the content of this page, so it takes the place of an introduction. */
function Letterhead({ language }: { language: LegalLanguage }) {
  const de = language === "de";
  return <>
    <address className="lg-letterhead">
      <strong>{OPERATOR}</strong>
      {ADDRESS.split("\n").map((line) => <span key={line}>{line}</span>)}
      {!de && <span>Germany</span>}
    </address>
    <div className="lg-actions">
      <a className="lg-action" data-primary href={`mailto:${EMAIL}`}>{de ? "E-Mail schreiben" : "Write an email"}</a>
      <a className="lg-action" href={DISCORD_CONTACT_URL} target="_blank" rel="noopener noreferrer">{de ? "Discord-Profil öffnen" : "Open Discord profile"}</a>
    </div>
  </>;
}

function CookieTotals({ language }: { language: LegalLanguage }) {
  const de = language === "de";
  const rows = [
    [COOKIES.length, de ? "Cookies" : "cookies"],
    [BROWSER_STORAGE.length, de ? "Einträge im Browserspeicher" : "browser storage entries"],
    [0, de ? "davon für Werbung oder Tracking" : "for advertising or tracking"],
  ] as const;
  return <ul className="lg-totals">{rows.map(([value, label]) => <li key={label}><strong>{value}</strong> {label}</li>)}</ul>;
}

export function LegalPage({ document, language }: { document: LegalDocument; language: LegalLanguage }) {
  const de = language === "de";
  const current = document.revisions[0];
  const numbered = document.slug === "terms";
  const position = LEGAL_DOCUMENTS.indexOf(document);
  const next = LEGAL_DOCUMENTS[(position + 1) % LEGAL_DOCUMENTS.length];
  const navigation = {
    language, current: document.path, numbered,
    documents: LEGAL_DOCUMENTS.map((entry) => ({ path: entry.path, name: pick(entry.name, language) })),
    sections: document.sections.map((section) => ({ id: section.id, title: pick(section.title, language) })),
  };
  return (
    <main className={`lg ${legalFont.variable}`} data-legal={document.slug} data-page-layout={document.slug} data-no-translate>
      <header className="lg-hero">
        <div className="lg-hero-text">
          <h1>{pick(document.headline, language)}</h1>
          <p className="lg-intro">{pick(document.intro, language)}</p>
          {document.slug === "imprint" && <Letterhead language={language} />}
          {document.slug === "cookies" && <CookieTotals language={language} />}
          <div className="lg-meta">
            <p>{de ? "Stand" : "Last updated"}: <time dateTime={current.date}>{legalDate(current.date, language)}</time>
              <span> · </span><a href="#fassungen">{de ? "Fassung" : "Version"} {current.version}</a></p>
            <PrintButton label={de ? "Drucken" : "Print"} />
          </div>
        </div>
        <LegalCloudy kind={document.slug} line={pick(document.cloudy, language)} />
      </header>

      <LegalSheet {...navigation} />
      <div className="lg-layout">
        <LegalRail {...navigation} />
        <div className="lg-body">
          {document.sections.map((section, index) => {
            const title = pick(section.title, language);
            return (
              <section key={section.id} className="lg-section" aria-labelledby={section.id}>
                {section.aliases?.map((alias) => <span key={alias} id={alias} className="lg-anchor" />)}
                <div className="lg-heading">
                  {numbered && <span className="lg-number" aria-hidden="true">{index + 1}</span>}
                  <h2 id={section.id} tabIndex={-1}>{title}</h2>
                  <SectionLink id={section.id} title={title} language={language} href={legalHref(document.path, language, section.id)} />
                </div>
                <div className="lg-content">{section.blocks.map((block, at) => <LegalBlockView key={at} block={block} language={language} />)}</div>
              </section>
            );
          })}

          <section className="lg-section lg-versions" aria-labelledby="fassungen">
            <div className="lg-heading"><h2 id="fassungen" tabIndex={-1}>{de ? "Fassungen" : "Versions"}</h2></div>
            <ol>{document.revisions.map((revision, index) => <li key={revision.version}>
              <p><strong>{revision.version}</strong> <time dateTime={revision.date}>{legalDate(revision.date, language)}</time>{index === 0 && <em>{de ? "Gültig" : "In force"}</em>}</p>
              <p><RichText text={pick(revision.summary, language)} language={language} /></p>
            </li>)}</ol>
          </section>
          <p className="lg-print-source">{websiteOrigin()}{document.path} · {de ? "Fassung" : "Version"} {current.version}, {legalDate(current.date, language)}</p>
          <Link className="lg-next" href={legalHref(next.path, language)}>
            <span><small>{de ? "Weiter mit" : "Continue with"}</small>{pick(next.headline, language)}</span><ArrowRight size={22} aria-hidden />
          </Link>
        </div>
      </div>
    </main>
  );
}
