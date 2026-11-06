import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { PUBLIC_FEATURES } from "@/lib/public-feature-content";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { localizedPublicPath } from "@/lib/public-seo";
import styles from "./features.module.css";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("features")!); }
export default async function FeaturesPage() {
  const language = await websiteLanguage();
  const de = language === "de";
  const href = (path: string) => localizedPublicPath(path, language);
  return <><SiteNav /><main className={styles.page} data-no-translate>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>CLOUDTIX / {de ? "FUNKTIONEN" : "FEATURES"}</p>
      <h1>{de ? "Ein Discord-Bot. Dein Ablauf." : "One Discord bot. Your workflow."}</h1>
      <p>{de ? "Tickets, Moderation, Teamverwaltung und Musik: Erfahre, was CloudTIX auf deinem Discord-Server übernimmt, wie du die Module einrichtest und welche Voraussetzungen sie haben." : "Tickets, moderation, team management and music: learn what CloudTIX does for your Discord server, how to configure its modules and what they require."}</p>
      <Link className={styles.primary} href="/dashboard">{de ? "Im Dashboard einrichten" : "Set up in the dashboard"} <span aria-hidden>↗</span></Link>
    </header>
    <div className={styles.grid}>{PUBLIC_FEATURES.map((feature, index) => <article key={feature.slug} className={styles.card} data-public-reveal>
      <span className={styles.eyebrow}>0{index + 1}</span>
      <h2><Link href={href(`/features/${feature.slug}`)}>{feature.label[language]}</Link></h2>
      <p>{feature.intro[language]}</p>
      <Link className={styles.textLink} href={href(`/features/${feature.slug}`)}>{de ? "Funktion und Einrichtung" : "Features and setup"} <span aria-hidden>→</span></Link>
    </article>)}</div>
    <section className={styles.section} data-public-reveal><h2>{de ? "Welche Module brauchst du?" : "Which modules do you need?"}</h2><p>{de ? "Starte mit einem konkreten Ablauf, etwa einem Support-Ticket oder einer Team-Abmeldung. Aktiviere die passenden Module und teste sie mit einem normalen Mitgliedskonto. Kostenlose Module sind der Einstieg; zusätzliche Funktionen und Limits findest du bei Premium." : "Start with a specific workflow, such as a support ticket or a team absence. Enable the relevant modules and test them with a regular member account. Free modules are the starting point; find additional features and limits on the Premium page."}</p>
      <nav className={styles.links} aria-label={de ? "Weitere Informationen" : "More information"}><Link href={href("/docs")}>{de ? "Dokumentation" : "Documentation"}</Link><Link href={href("/commands")}>{de ? "Aktuelle Befehle" : "Current commands"}</Link><Link href={href("/premium")}>Premium</Link></nav>
    </section>
  </main></>;
}
