"use client";
import { Check, Glasses, Ribbon, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useCloudy } from "./cloudy-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_HATS } from "@/lib/cloudy-accessories";
import { CloudyHatArt } from "./cloudy-hat";
import type { CloudyAccessories } from "@/lib/cloudy";

export function CloudyWardrobe() {
  const { accessories, ready, saving, saveAccessories, userId } = useCloudy();
  const { language } = useLanguage();
  const en = language === "en";
  const choose = async (patch: Partial<CloudyAccessories>) => {
    try {
      await saveAccessories({ ...accessories, ...patch });
    } catch {
      toast.error(
        en
          ? "Saved on this device. Cloudy will sync your choice when the connection returns."
          : "Auf diesem Gerät gespeichert. Cloudy synchronisiert deine Auswahl, sobald die Verbindung wieder funktioniert.",
      );
    }
  };
  return (
    <fieldset className="cloudy-wardrobe" disabled={!ready || saving}>
      <legend>{en ? "Cloudy's wardrobe" : "Cloudys Kleiderschrank"}</legend>
      <p>
        {en
          ? "Pick a hat, then add a bow or sunglasses. Your cloud changes straight away."
          : "Wähle einen Hut und kombiniere ihn mit Schleife oder Sonnenbrille. Deine Wolke zieht ihn sofort an."}
      </p>
      <div
        className="cloudy-hat-grid"
        role="group"
        aria-label={en ? "Choose a hat" : "Hut auswählen"}
      >
        {CLOUDY_HATS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={accessories.hat === item.id}
            onClick={() => void choose({ hat: item.id })}
          >
            <svg
              viewBox="12 -5 86 63"
              aria-hidden="true"
              className="cloudy-hat-preview"
            >
              {item.id === "none" ? (
                <g fill="none" stroke="#b7cce7" strokeWidth="2">
                  <circle cx="53" cy="23" r="17" />
                  <path d="m41 35 24-24" />
                </g>
              ) : (
                <CloudyHatArt hat={item.id} />
              )}
            </svg>
            <span>{item.label[en ? 1 : 0]}</span>
            {accessories.hat === item.id && (
              <Check
                size={13}
                className="cloudy-choice-check"
                aria-hidden="true"
              />
            )}
          </button>
        ))}
      </div>
      <div className="cloudy-wardrobe-options">
        <button
          type="button"
          aria-pressed={accessories.bow}
          onClick={() => void choose({ bow: !accessories.bow })}
        >
          <Ribbon size={16} />
          {en ? "Bow" : "Schleife"}
          {accessories.bow && <Check size={13} />}
        </button>
        <button
          type="button"
          aria-pressed={accessories.glasses}
          onClick={() => void choose({ glasses: !accessories.glasses })}
        >
          <Glasses size={16} />
          {en ? "Sunglasses" : "Sonnenbrille"}
          {accessories.glasses && <Check size={13} />}
        </button>
        <button
          type="button"
          onClick={() =>
            void choose({ hat: "none", bow: false, glasses: false })
          }
        >
          <RotateCcw size={14} />
          {en ? "Reset look" : "Aussehen zurücksetzen"}
        </button>
      </div>
      <p>
        {accessories.hat === "none" &&
          (en
            ? "Without a hat, I wear my nightcap from 8 pm to 7 am. "
            : "Ohne eigenen Hut trage ich von 20 bis 7 Uhr meine Schlafmütze. ")}
        {userId
          ? en
            ? "Saved with your account."
            : "Mit deinem Konto gespeichert."
          : en
            ? "Saved on this device."
            : "Auf diesem Gerät gespeichert."}
      </p>
    </fieldset>
  );
}
