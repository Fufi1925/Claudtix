import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { PUBLIC_FEATURES, publicFeature } from "@/lib/public-feature-content";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { localizedPublicPath } from "@/lib/public-seo";
import styles from "../features.module.css";

type Props = { params: Promise<{ feature: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return PUBLIC_FEATURES.map(feature => ({ feature: feature.slug })); }
export async function generateMetadata({ params }: Props) {
  const feature = publicFeature((await params).feature);
  if (!feature) notFound();
  return publicPageMetadata(previewBySlug(`features-${feature.slug}`)!);
}
export default async function FeaturePage({ params }: Props) {
  const feature = publicFeature((await params).feature);
  if (!feature) notFound();
  const language = await websiteLanguage(), de = language === "de";
  const href = (path: string) => localizedPublicPath(path, language);
  return <><SiteNav /><main className={styles.page} data-no-translate>
    <nav className={styles.breadcrumbs} aria-label={de ? "Brotkrümelnavigation" : "Breadcrumb"}><Link href={href("/")}>CloudTIX</Link><span aria-hidden>/</span><Link href={href("/features")}>{de ? "Funktionen" : "Features"}</Link><span aria-hidden>/</span><span aria-current="page">{feature.label[language]}</span></nav>
    <header className={styles.hero}><p className={styles.eyebrow}>CLOUDTIX / DISCORD BOT</p><h1>{feature.label[language]}</h1><p>{feature.intro[language]}</p><Link className={styles.primary} href="/dashboard">{de ? "Im Dashboard einrichten" : "Set up in the dashboard"} <span aria-hidden>↗</span></Link></header>
    <div className={styles.reading}><article>{feature.sections.map(section => <section className={styles.section} key={section.title.en} data-public-reveal><h2>{section.title[language]}</h2><p>{section.text[language]}</p></section>)}
      <section className={styles.section} data-public-reveal><h2>{de ? "So richtest du es ein" : "How to set it up"}</h2><ol className={styles.steps}>{feature.steps.map(step => <li key={step.en}>{step[language]}</li>)}</ol></section>
      <aside className={styles.note}><h2>{de ? "Gut zu wissen" : "Good to know"}</h2><p>{feature.note[language]}</p></aside>
      <nav className={styles.links} aria-label={de ? "Einrichtung und Befehle" : "Setup and commands"}><Link href={href(feature.docs)}>{de ? "Anleitung öffnen" : "Open the guide"}</Link>{feature.docs !== "/commands" && <Link href={href("/commands")}>{de ? "Befehle ansehen" : "View commands"}</Link>}<Link href={href("/premium")}>Premium</Link></nav>
    </article><nav className={styles.related} aria-label={de ? "Weitere Funktionen" : "Related features"}><h2>{de ? "Auch entdecken" : "Explore more"}</h2>{PUBLIC_FEATURES.filter(item => item.slug !== feature.slug).map(item => <Link key={item.slug} href={href(`/features/${item.slug}`)}>{item.label[language]} <span aria-hidden>↗</span></Link>)}</nav></div>
  </main></>;
}
