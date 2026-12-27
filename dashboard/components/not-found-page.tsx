"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import "./not-found-page.css";

/** The same Cloudy artwork as the companion, with a local dizzy expression. */
function DizzyCloudy() {
  return (
    <div className="ct-not-found-cloudy" aria-hidden="true">
      <span className="ct-not-found-question">?</span>
      <span className="ct-not-found-spark ct-not-found-spark-left">✧</span>
      <span className="ct-not-found-spark ct-not-found-spark-right">✧</span>
      <div className="ct-not-found-figure">
        <CloudyFace action="curious" eyes="none" />
        <svg className="ct-not-found-expression" viewBox="0 0 120 90" fill="none">
          <g transform="translate(.5 -4)">
          <g className="ct-not-found-eyes">
            <ellipse cx="44" cy="51" rx="8.2" ry="9" fill="#fff" />
            <ellipse cx="77" cy="51" rx="8.2" ry="9" fill="#fff" />
            {[44, 77].map((x, index) => (
              <g key={x} transform={`translate(${x} 51)`}>
                <path
                  className={`ct-not-found-spiral ${index ? "ct-not-found-spiral-reverse" : ""}`}
                  d="M0 0c-1.5-1.5-3.7.6-2.6 2.3 1.6 2.4 5.8 1.5 6.3-1.7.7-4.2-5.1-6.5-8.5-3.6-4.7 4 .1 10.4 5.7 9.1"
                  stroke="#283449"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </g>
            ))}
          </g>
          <path d="m54 64 3-2 4 3 4-3 3 2" stroke="#283449" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <span className="ct-not-found-cloudy-shadow" />
    </div>
  );
}

export function NotFoundPage() {
  const { language } = useLanguage();
  const router = useRouter();
  const en = language === "en";
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.replace("/");
  };

  return (
    <main className="ct-not-found-page theme-filter-reset" data-cloudtix-not-found data-no-translate>
      <div className="ct-not-found-backdrop" aria-hidden="true" />
      <div className="ct-not-found-scene">
        <section className="ct-not-found-card" aria-labelledby="ct-not-found-title">
          <DizzyCloudy />
          <span className="ct-not-found-code">404 · {en ? "LOST IN THE CLOUDS" : "IN DEN WOLKEN VERLOREN"}</span>
          <h1 id="ct-not-found-title">{en ? "Page not found" : "Seite nicht gefunden"}</h1>
          <p>{en
            ? "This page doesn’t exist or has moved. Even Cloudy has lost its way."
            : "Diese Seite gibt es nicht oder sie wurde verschoben. Selbst Cloudy hat sich verlaufen."}</p>
          <div className="ct-not-found-actions">
            <button type="button" onClick={back}><ArrowLeft size={16} aria-hidden="true" />{en ? "Go back" : "Zurück"}</button>
            <Link href="/" className="ct-not-found-home">{en ? "Back to home" : "Zur Startseite"}<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>
    </main>
  );
}
