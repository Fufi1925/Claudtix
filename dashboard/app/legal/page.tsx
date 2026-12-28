import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { LegalCloudy } from "@/components/legal/legal-cloudy";
import { legalFont } from "@/components/legal/legal-page";
import { LegalSearch } from "@/components/legal/legal-search";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { EMAIL } from "@/lib/legal";
import { LEGAL_DOCUMENTS, legalDate } from "@/lib/legal-content";
import { legalHref } from "@/lib/legal-content/paths";
import { pick, type Text } from "@/lib/legal-content/types";
import { previewBySlug } from "@/lib/link-previews";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("legal")!); }

/** Things people come here to do, each with the shortest way there. */
const TASKS: { text: Text; path: string; hash: string; localized?: true }[] = [
  { text: ["Meine Daten herunterladen", "Download my data"], path: "/konto", hash: "datenschutz" },
  { text: ["Mein Konto löschen", "Delete my account"], path: "/konto", hash: "gefahrenbereich" },
  { text: ["Boost-Premium widerrufen", "Withdraw from Boost Premium"], path: "/dashboard/premium/widerruf", hash: "" },
  { text: ["Rechtswidrige Inhalte melden", "Report illegal content"], path: "/imprint", hash: "inhalte-melden", localized: true },
  { text: ["Meine Rechte beim Datenschutz", "My privacy rights"], path: "/privacy", hash: "rechte", localized: true },
];

export default async function LegalOverviewPage() {
  const language = await websiteLanguage();
  const de = language === "de";
  return (
    <main className={`lg ${legalFont.variable}`} data-legal="overview" data-page-layout="legal" data-no-translate>
      <header className="lg-hero">
        <div className="lg-hero-text">
          <h1>{de ? "Rechtliches" : "Legal"}</h1>
          <p className="lg-intro">{de ? "Alle Dokumente zu CloudTIX an einem Ort." : "All CloudTIX documents in one place."}</p>
          <LegalSearch language={language} />
        </div>
        <LegalCloudy kind="legal" line={de ? "Such nach einem Wort, ich finde die passende Stelle." : "Search for a word and I’ll find the right section."} />
      </header>
      <nav className="lg-index" aria-label={de ? "Rechtliche Dokumente" : "Legal documents"}>
        <ul>{LEGAL_DOCUMENTS.map((document) => <li key={document.slug}>
          <Link href={legalHref(document.path, language)}>
            <h2>{pick(document.headline, language)}</h2>
            <p>{pick(document.about, language)}</p>
            <small>{de ? "Stand" : "Updated"} {legalDate(document.revisions[0].date, language)}</small>
            <ArrowRight size={22} aria-hidden />
          </Link>
        </li>)}</ul>
      </nav>
      <section className="lg-tasks" aria-labelledby="aufgaben">
        <h2 id="aufgaben">{de ? "Schnell erledigt" : "Quick actions"}</h2>
        <ul>
          {TASKS.map((task) => <li key={task.path + task.hash}><Link href={task.localized ? legalHref(task.path, language, task.hash) : `${task.path}${task.hash && `#${task.hash}`}`}>{pick(task.text, language)}<ArrowRight size={17} aria-hidden /></Link></li>)}
          <li><a href={`mailto:${EMAIL}`}>{de ? "Frage per E-Mail stellen" : "Ask a question by email"}<ArrowUpRight size={17} aria-hidden /></a></li>
        </ul>
      </section>
    </main>
  );
}
