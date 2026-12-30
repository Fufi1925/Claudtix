"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { Check, Dices, RotateCcw, Shirt } from "lucide-react";
import { toast } from "sonner";
import { useCloudy } from "./cloudy-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  CLOUDY_DEFAULT_LOOK,
  CLOUDY_EXTRAS,
  CLOUDY_HATS,
  CLOUDY_OUTFITS,
  CLOUDY_PLAIN_LOOK,
  CLOUDY_SKINS,
  sameCloudyLook,
} from "@/lib/cloudy-accessories";
import { CloudyFace } from "./cloudy-face";
import type { CloudyAccessories } from "@/lib/cloudy";
import { CLOUDY_CLOSET_PATH } from "@/lib/cloudy-closet";

type WardrobeTab = "skins" | "hats" | "outfits" | "extras";
const TABS: { id: WardrobeTab; label: [string, string] }[] = [
  { id: "skins", label: ["Farbe", "Colour"] },
  { id: "hats", label: ["Hüte", "Hats"] },
  { id: "outfits", label: ["Kleidung", "Clothing"] },
  { id: "extras", label: ["Extras", "Extras"] },
];

export function CloudyWardrobe() {
  const { accessories, ready, saving, saveAccessories, userId, shuffle, setShuffle, randomLook } = useCloudy();
  const { language } = useLanguage();
  const [tab, setTab] = useState<WardrobeTab>("skins");
  const id = useId();
  const en = language === "en";
  const label = en ? 1 : 0;
  const choose = (patch: Partial<CloudyAccessories>) =>
    keep(() => saveAccessories({ ...accessories, ...patch }));
  const keep = async (change: () => Promise<void>) => {
    try {
      await change();
    } catch {
      toast.error(
        en
          ? "Your look is saved here. Cloudy will sync it when the connection returns."
          : "Dein Look ist hier gespeichert. Cloudy synchronisiert ihn, sobald die Verbindung wieder funktioniert.",
      );
    }
  };
  const named = (list: readonly { id: string; label: readonly [string, string] }[], value: string) =>
    list.find((item) => item.id === value)?.label[label] || "";
  const choices = [
    accessories.skin !== "classic" ? named(CLOUDY_SKINS, accessories.skin) : "",
    accessories.hat !== "none" ? named(CLOUDY_HATS, accessories.hat) : "",
    accessories.outfit !== "none" ? named(CLOUDY_OUTFITS, accessories.outfit) : "",
    ...CLOUDY_EXTRAS.map((item) => (accessories[item.id] ? item.label[label] : "")),
  ].filter(Boolean);
  const plain: CloudyAccessories = { ...CLOUDY_PLAIN_LOOK, skin: accessories.skin };
  /** Every tile shows the finished figure, so nothing looks different once worn. */
  const tile = (
    key: string,
    name: string,
    pressed: boolean,
    look: Partial<CloudyAccessories>,
    patch: Partial<CloudyAccessories>,
  ) => (
    <button
      key={key}
      type="button"
      aria-pressed={pressed}
      data-look={key}
      onClick={() => void choose(patch)}
    >
      <span className="cloudy-look-preview">
        <CloudyFace still accessories={{ ...plain, ...look }} />
      </span>
      <span>{name}</span>
      {pressed && <Check size={13} className="cloudy-choice-check" aria-hidden="true" />}
    </button>
  );

  return (
    <fieldset
      className="cloudy-wardrobe"
      disabled={!ready || saving}
      aria-busy={saving}
    >
      <legend>{en ? "Cloudy's wardrobe" : "Cloudys Kleiderschrank"}</legend>
      <div className="cloudy-wardrobe-stage">
        <span className="cloudy-wardrobe-figure" aria-hidden="true">
          <CloudyFace still happy accessories={accessories} />
        </span>
        <p className="cloudy-wardrobe-look" aria-live="polite">
          {saving
            ? en
              ? "Saving your look…"
              : "Dein Look wird gespeichert…"
            : choices.join(" · ") || (en ? "Classic Cloudy" : "Cloudy pur")}
        </p>
      </div>
      <div className="cloudy-random">
        <button
          type="button"
          className="cloudy-button is-primary"
          data-cloudy-random
          onClick={() => void keep(randomLook)}
        >
          <Dices size={18} />
          {en ? "Random look" : "Zufälliger Look"}
        </button>
        {userId && (
          <Link className="cloudy-button" href={CLOUDY_CLOSET_PATH}>
            <Shirt size={17} aria-hidden="true" />
            {en ? "Walk-in wardrobe" : "Begehbarer Schrank"}
          </Link>
        )}
        <button
          type="button"
          role="switch"
          aria-checked={shuffle}
          className="cloudy-switch"
          onClick={() => setShuffle(!shuffle)}
        >
          <span>
            {en ? "New look on every visit" : "Bei jedem Besuch ein neuer Look"}
          </span>
          <i aria-hidden="true" />
        </button>
      </div>
      <div
        className="cloudy-segments"
        role="tablist"
        aria-label={en ? "Wardrobe categories" : "Kategorien im Kleiderschrank"}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          const current = TABS.findIndex((item) => item.id === tab);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? TABS.length - 1
                : (current +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    TABS.length) %
                  TABS.length;
          setTab(TABS[next].id);
          event.currentTarget
            .querySelectorAll<HTMLButtonElement>("[role=tab]")
            [next]?.focus();
        }}
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`${id}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`${id}-panel`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
          >
            {item.label[label]}
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="cloudy-wardrobe-panel"
      >
        {tab === "skins" && (
          <div
            className="cloudy-outfit-grid"
            role="group"
            aria-label={en ? "Choose a colour" : "Farbe auswählen"}
          >
            {CLOUDY_SKINS.map((item) =>
              tile(item.id, item.label[label], accessories.skin === item.id, { skin: item.id }, { skin: item.id }),
            )}
          </div>
        )}
        {tab === "hats" && (
          <div
            className="cloudy-outfit-grid"
            role="group"
            aria-label={en ? "Choose a hat" : "Hut auswählen"}
          >
            {CLOUDY_HATS.map((item) =>
              tile(item.id, item.label[label], accessories.hat === item.id, { hat: item.id }, { hat: item.id }),
            )}
          </div>
        )}
        {tab === "outfits" && (
          <div
            className="cloudy-outfit-grid"
            role="group"
            aria-label={en ? "Choose clothing" : "Kleidung auswählen"}
          >
            {CLOUDY_OUTFITS.map((item) =>
              tile(item.id, item.label[label], accessories.outfit === item.id, { outfit: item.id }, { outfit: item.id }),
            )}
          </div>
        )}
        {tab === "extras" && (
          <div
            className="cloudy-outfit-grid"
            role="group"
            aria-label={en ? "Combine extras" : "Extras kombinieren"}
          >
            {CLOUDY_EXTRAS.map((item) =>
              tile(item.id, item.label[label], accessories[item.id], { [item.id]: true }, { [item.id]: !accessories[item.id] }),
            )}
          </div>
        )}
      </div>
      <div className="cloudy-wardrobe-footer">
        <p className="cloudy-note">
          {accessories.hat === "none" &&
            (en ? "Nightcap: 8 pm–7 am. " : "Schlafmütze: 20–7 Uhr. ")}
          {userId
            ? en
              ? "Saved with your account."
              : "In deinem Konto gespeichert."
            : en
              ? "Saved on this device."
              : "Auf diesem Gerät gespeichert."}
        </p>
        <button
          type="button"
          className="cloudy-button"
          disabled={sameCloudyLook(accessories, CLOUDY_DEFAULT_LOOK)}
          onClick={() => void choose(CLOUDY_DEFAULT_LOOK)}
        >
          <RotateCcw size={14} />
          {en ? "Reset" : "Zurücksetzen"}
        </button>
      </div>
    </fieldset>
  );
}
