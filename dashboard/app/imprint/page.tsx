import Link from "next/link";
import { ArrowLeft, ArrowUpRight, FileText, Mail, MapPin, UserRound } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { ADDRESS, EMAIL, OPERATOR, RESPONSIBLE } from "@/lib/legal";
import styles from "./imprint.module.css";

export const metadata = linkPreviewMetadata(previewBySlug("imprint")!);

export default function ImprintPage() {
  return (
    <div className={styles.page}>
      <SiteNav />
      <main className={styles.main} aria-labelledby="imprint-title">
        <Link href="/" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> Zur Startseite
        </Link>
        <header className={styles.heading}>
          <span className={styles.icon}><FileText size={23} aria-hidden="true" /></span>
          <h1 id="imprint-title">Impressum</h1>
        </header>
        <div className={styles.layout}>
          <section className={styles.details} aria-label="Anbieterangaben">
            <dl>
              <div className={styles.row}>
                <dt><span className={styles.rowIcon}><UserRound size={19} aria-hidden="true" /></span>Inhaber</dt>
                <dd data-no-translate>{OPERATOR}</dd>
              </div>
              <div className={styles.row}>
                <dt><span className={styles.rowIcon}><MapPin size={19} aria-hidden="true" /></span>Adresse</dt>
                <dd data-no-translate>{ADDRESS}</dd>
              </div>
              <div className={styles.row}>
                <dt><span className={styles.rowIcon}><UserRound size={19} aria-hidden="true" /></span>Verantwortlicher</dt>
                <dd data-no-translate>{RESPONSIBLE}</dd>
              </div>
            </dl>
          </section>
          <section className={styles.contact} aria-labelledby="imprint-email-title">
            <span className={styles.contactIcon}><Mail size={23} aria-hidden="true" /></span>
            <h2 id="imprint-email-title">E-Mail</h2>
            <a href={`mailto:${EMAIL}`} className={styles.email} data-no-translate>{EMAIL}</a>
            <a href={`mailto:${EMAIL}`} className={styles.emailButton}>
              E-Mail schreiben <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </section>
        </div>
      </main>
    </div>
  );
}
