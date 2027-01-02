"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import type { Copy } from "@/lib/community-events";
import { DESIGN_STEPS, type DesignStep } from "@/lib/guild-design";
import { BioField, FontField, LogoField, NameField, PictureField, type DesignProps } from "./design-fields";

export const pictureWords = (kind: "avatar" | "banner", t: Copy): { title: string; text: string } => kind === "avatar"
  ? { title: t("Profilbild", "Profile picture"), text: t("Am besten quadratisch. Discord schneidet es rund zu.", "Square works best. Discord crops it to a circle.") }
  : { title: "Banner", text: t("Breites Bild oben im Profil, am besten 680 × 240.", "Wide picture at the top of the profile, ideally 680 × 240.") };

/** First visit: name, pictures, a short text. Everything is optional and saved step by step. */
export function DesignSetup({ step, back, saving, onNext, onBack, onSkip, ...fields }: DesignProps & {
  step: DesignStep; back: boolean; saving: boolean; onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  const { t, busy } = fields, heading = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } heading.current?.focus(); }, [step]);
  const index = DESIGN_STEPS.indexOf(step), last = index === DESIGN_STEPS.length - 1, changed = Object.keys(fields.draft).length > 0;
  return <form className="ct-look-setup" aria-labelledby="ct-look-setup-title" onSubmit={(event) => { event.preventDefault(); if (!busy) onNext(); }}>
    <p className="ct-stats-step"><span aria-hidden="true">{DESIGN_STEPS.map((key, place) => <i key={key} data-on={place <= index || undefined} />)}</span>{t(`Schritt ${index + 1} von ${DESIGN_STEPS.length}`, `Step ${index + 1} of ${DESIGN_STEPS.length}`)}</p>
    <div className="ct-stats-pane" key={step} data-back={back || undefined}>
      <h2 id="ct-look-setup-title" ref={heading} tabIndex={-1}>{{ name: t("Wie soll der Bot heißen?", "What should the bot be called?"), images: t("Welches Gesicht bekommt er?", "Which face does it get?"), bio: t("Was sollen alle über ihn wissen?", "What should everyone know about it?") }[step]}</h2>
      {step === "name" ? <><NameField {...fields} /><FontField {...fields} /></>
        : step === "images" ? <><PictureField {...fields} kind="avatar" {...pictureWords("avatar", t)} /><LogoField {...fields} /><PictureField {...fields} kind="banner" {...pictureWords("banner", t)} /></>
          : <BioField {...fields} />}
    </div>
    <div className="ct-vanity-actions">
      <button type="submit" className="ct-hero-button" disabled={busy} aria-busy={saving}>{saving ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : !last && <ArrowRight size={18} aria-hidden="true" />}{saving ? t("Discord übernimmt …", "Discord is applying…") : last ? t("Fertig", "Finish") : changed ? t("Übernehmen und weiter", "Apply and continue") : t("Weiter", "Continue")}</button>
      {index > 0 && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={onBack}>{t("Zurück", "Back")}</button>}
      <button type="button" className="ct-stats-skip" disabled={busy} onClick={onSkip}>{t("Nichts ändern", "Change nothing")}</button>
    </div>
  </form>;
}
