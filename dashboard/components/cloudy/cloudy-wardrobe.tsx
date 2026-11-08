"use client";
import { useEffect, useId, useState } from "react";
import {
  Check,
  Glasses,
  Ribbon,
  RotateCcw,
  Shirt,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useCloudy } from "./cloudy-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_HATS, CLOUDY_OUTFITS } from "@/lib/cloudy-accessories";
import { CloudyHatArt, SantaHatDrawing } from "./cloudy-hat";
import { christmasHatLocked } from "@/lib/christmas-hat";
import { CloudyClothingArt } from "./cloudy-clothing";
import type { CloudyAccessories } from "@/lib/cloudy";

type WardrobeTab = "hats" | "outfits" | "extras";
const TABS: WardrobeTab[] = ["hats", "outfits", "extras"];
const CLOUD_OUTLINE =
  "M29 77C15 77 6 68 6 57c0-10 7-19 18-21 2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z";

export function CloudyWardrobe() {
  const { accessories, ready, saving, saveAccessories, userId } = useCloudy();
  const { language } = useLanguage();
  const [tab, setTab] = useState<WardrobeTab>("hats");
  const [hatLocked, setHatLocked] = useState(christmasHatLocked);
  useEffect(() => { const timer = setInterval(() => setHatLocked(christmasHatLocked()), 60000); return () => clearInterval(timer); }, []);
  const id = useId();
  const en = language === "en";
  const label = en ? 1 : 0;
  const choose = async (patch: Partial<CloudyAccessories>) => {
    try {
      await saveAccessories({ ...accessories, ...patch });
    } catch {
      toast.error(
        en
          ? "Your look is saved here. Cloudy will sync it when the connection returns."
          : "Dein Look ist hier gespeichert. Cloudy synchronisiert ihn, sobald die Verbindung wieder funktioniert.",
      );
    }
  };
  const selectedHat = CLOUDY_HATS.find((item) => item.id === accessories.hat);
  const selectedOutfit = CLOUDY_OUTFITS.find(
    (item) => item.id === accessories.outfit,
  );
  const choices = [
    hatLocked ? (en ? "Christmas hat" : "Weihnachtsmütze") : selectedHat && accessories.hat !== "none" ? selectedHat.label[label] : "",
    selectedOutfit && accessories.outfit !== "none"
      ? selectedOutfit.label[label]
      : "",
    accessories.bow ? (en ? "Bow" : "Schleife") : "",
    accessories.glasses ? (en ? "Sunglasses" : "Sonnenbrille") : "",
  ].filter(Boolean);

  return (
    <fieldset
      className="cloudy-wardrobe cloudy-wardrobe-v2"
      disabled={!ready || saving}
      aria-busy={saving}
    >
      <legend>{en ? "Cloudy's wardrobe" : "Cloudys Kleiderschrank"}</legend>
      <p className="cloudy-wardrobe-intro">
        {en
          ? "Mix a hat, an outfit and your favourite extras."
          : "Kombiniere einen Hut, Kleidung und deine Lieblings-Extras."}
      </p>
      <div
        className="cloudy-wardrobe-tabs"
        role="tablist"
        aria-label={en ? "Accessory categories" : "Accessoire-Kategorien"}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          const current = TABS.indexOf(tab);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? TABS.length - 1
                : (current +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    TABS.length) %
                  TABS.length;
          setTab(TABS[next]);
          event.currentTarget
            .querySelectorAll<HTMLButtonElement>("[role=tab]")
            [next]?.focus();
        }}
      >
        {TABS.map((item) => (
          <button
            key={item}
            id={id + "-" + item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            aria-controls={id + "-panel"}
            tabIndex={tab === item ? 0 : -1}
            onClick={() => setTab(item)}
          >
            {item === "hats" ? (
              <Sparkles size={14} />
            ) : item === "outfits" ? (
              <Shirt size={14} />
            ) : (
              <Ribbon size={14} />
            )}
            {item === "hats"
              ? en
                ? "Hats"
                : "Hüte"
              : item === "outfits"
                ? en
                  ? "Clothing"
                  : "Kleidung"
                : "Extras"}
          </button>
        ))}
      </div>
      <div
        id={id + "-panel"}
        role="tabpanel"
        aria-labelledby={id + "-" + tab}
        className="cloudy-wardrobe-panel"
      >
        {tab === "hats" && (
          <div className={hatLocked ? "cloudy-hat-lock" : undefined}>
          <div
            className="cloudy-outfit-grid"
            inert={hatLocked || undefined}
            aria-hidden={hatLocked || undefined}
            role="group"
            aria-label={en ? "Choose a hat" : "Hut auswählen"}
          >
            {CLOUDY_HATS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={hatLocked}
                aria-pressed={accessories.hat === item.id}
                onClick={() => void choose({ hat: item.id })}
              >
                <svg
                  viewBox="5 -7 110 59"
                  aria-hidden="true"
                  className="cloudy-look-preview"
                  fill="none"
                >
                  {item.id === "none" ? (
                    <NoAccessory />
                  ) : (
                    <>
                      <path d={CLOUD_OUTLINE} fill="#dcecff" opacity=".12" />
                      <CloudyHatArt hat={item.id} preview />
                    </>
                  )}
                </svg>
                <span>{item.label[label]}</span>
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
          {hatLocked && <div className="cloudy-hat-lock-message" role="status"><svg viewBox="20 -12 75 48" width="76" height="50" aria-hidden="true"><SantaHatDrawing /></svg><strong>{en ? "Christmas hat" : "Weihnachtsmütze"}</strong><span>{en ? "You can change hats again after Christmas." : "Nach Weihnachten wieder änderbar."}</span></div>}
          </div>
        )}
        {tab === "outfits" && (
          <div
            className="cloudy-outfit-grid"
            role="group"
            aria-label={en ? "Choose clothing" : "Kleidung auswählen"}
          >
            {CLOUDY_OUTFITS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={(accessories.outfit || "none") === item.id}
                onClick={() => void choose({ outfit: item.id })}
              >
                <svg
                  viewBox="0 31 120 61"
                  aria-hidden="true"
                  className="cloudy-look-preview"
                  fill="none"
                >
                  {item.id === "none" ? (
                    <NoAccessory outfit />
                  ) : (
                    <>
                      <CloudyClothingArt outfit={item.id} layer="back" />
                      <path d={CLOUD_OUTLINE} fill="#dcecff" opacity=".15" />
                      <CloudyClothingArt outfit={item.id} />
                    </>
                  )}
                </svg>
                <span>{item.label[label]}</span>
                {(accessories.outfit || "none") === item.id && (
                  <Check
                    size={13}
                    className="cloudy-choice-check"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        )}
        {tab === "extras" && (
          <div
            className="cloudy-wardrobe-extras"
            role="group"
            aria-label={en ? "Combine extras" : "Extras kombinieren"}
          >
            <button
              type="button"
              aria-pressed={accessories.bow}
              onClick={() => void choose({ bow: !accessories.bow })}
            >
              <Ribbon size={25} />
              <span>{en ? "Bow" : "Schleife"}</span>
              {accessories.bow && (
                <Check
                  size={13}
                  className="cloudy-choice-check"
                  aria-hidden="true"
                />
              )}
            </button>
            <button
              type="button"
              aria-pressed={accessories.glasses}
              onClick={() => void choose({ glasses: !accessories.glasses })}
            >
              <Glasses size={25} />
              <span>{en ? "Sunglasses" : "Sonnenbrille"}</span>
              {accessories.glasses && (
                <Check
                  size={13}
                  className="cloudy-choice-check"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        )}
      </div>
      <div className="cloudy-wardrobe-footer">
        <p className="cloudy-wardrobe-look" aria-live="polite">
          {saving
            ? en
              ? "Saving your look…"
              : "Dein Look wird gespeichert…"
            : choices.join(" · ") || (en ? "Classic Cloudy" : "Cloudy pur")}
        </p>
        <button
          type="button"
          className="cloudy-wardrobe-reset"
          onClick={() =>
            void choose({
              hat: "none",
              outfit: "none",
              bow: false,
              glasses: false,
            })
          }
        >
          <RotateCcw size={13} />
          {en ? "Reset" : "Zurücksetzen"}
        </button>
      </div>
      <p className="cloudy-wardrobe-note">
        {!hatLocked && accessories.hat === "none" &&
          (en ? "Nightcap: 8 pm–7 am. " : "Schlafmütze: 20–7 Uhr. ")}
        {userId
          ? en
            ? "Saved with your account."
            : "In deinem Konto gespeichert."
          : en
            ? "Saved on this device."
            : "Auf diesem Gerät gespeichert."}
      </p>
    </fieldset>
  );
}

function NoAccessory({ outfit = false }: { outfit?: boolean }) {
  return (
    <g
      fill="none"
      stroke="#b7cce7"
      strokeWidth="2.4"
      transform={outfit ? "translate(7 38)" : "translate(7 -2)"}
    >
      <circle cx="53" cy="23" r="17" />
      <path d="m41 35 24-24" />
    </g>
  );
}
