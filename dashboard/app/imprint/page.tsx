import Link from "next/link";
import { ArrowLeft, ArrowUpRight, FileText, Mail, MapPin, MessageCircle, UserRound } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { PublicPageHeading } from "@/components/public-page-art";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { ADDRESS, DISCORD_CONTACT_NAME, DISCORD_CONTACT_URL, EMAIL, OPERATOR, RESPONSIBLE } from "@/lib/legal";
import styles from "./imprint.module.css";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("imprint")!); }

export default function ImprintPage() {
  return (
    <div className={styles.page} data-page-layout="imprint">
      <SiteNav />
      <main className={styles.main} aria-labelledby="imprint-title">
        <Link href="/" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> Zur Startseite
        </Link>
        <header className={styles.heading}>
          <div id="imprint-title"><PublicPageHeading kind="imprint" title="Impressum" /></div>
        </header>
        <div className={styles.layout}>
          <section data-public-reveal className={styles.details} aria-label="Anbieterangaben">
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
          <section data-public-reveal="drift" className={styles.contact} aria-label="Kontaktmöglichkeiten">
            <div className={styles.contactMethod}>
              <div className={styles.contactHeading}>
                <span className={styles.contactIcon}><Mail size={20} aria-hidden="true" /></span>
                <h2>E-Mail</h2>
              </div>
              <a href={`mailto:${EMAIL}`} className={styles.email} data-no-translate>{EMAIL}</a>
              <a href={`mailto:${EMAIL}`} className={styles.emailButton}>
                E-Mail schreiben <ArrowUpRight size={17} aria-hidden="true" />
              </a>
            </div>
            <div className={styles.contactMethod}>
              <div className={styles.contactHeading}>
                <span className={styles.contactIcon}><MessageCircle size={20} aria-hidden="true" /></span>
                <h2>Discord</h2>
              </div>
              <a href={DISCORD_CONTACT_URL} className={styles.email} target="_blank" rel="noopener noreferrer" data-no-translate>
                {DISCORD_CONTACT_NAME}
              </a>
              <a href={DISCORD_CONTACT_URL} className={`${styles.emailButton} ${styles.secondaryButton}`} target="_blank" rel="noopener noreferrer">
                Discord-Profil öffnen <ArrowUpRight size={17} aria-hidden="true" />
              </a>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
