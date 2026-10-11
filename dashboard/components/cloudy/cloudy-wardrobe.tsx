"use client";
import { toast } from "sonner";
import { useCloudy } from "./cloudy-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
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
      <legend>{en ? "Cloudy's wardrobe" : "Cloudys Accessoires"}</legend>
      <label>
        {en ? "Hat" : "Hut"}
        <select
          value={accessories.hat}
          onChange={(event) =>
            void choose({ hat: event.target.value as CloudyAccessories["hat"] })
          }
        >
          <option value="none">
            {en
              ? "No hat · nightcap in the evening"
              : "Ohne Hut · abends Schlafmütze"}
          </option>
          <option value="cap">{en ? "Blue cap" : "Blaue Kappe"}</option>
          <option value="party">{en ? "Party hat" : "Partyhut"}</option>
          <option value="top">{en ? "Top hat" : "Zylinder"}</option>
        </select>
      </label>
      <div className="cloudy-wardrobe-options">
        <button
          type="button"
          aria-pressed={accessories.bow}
          onClick={() => void choose({ bow: !accessories.bow })}
        >
          {en ? "Bow" : "Schleife"} {accessories.bow ? "✓" : "+"}
        </button>
        <button
          type="button"
          aria-pressed={accessories.glasses}
          onClick={() => void choose({ glasses: !accessories.glasses })}
        >
          {en ? "Sunglasses" : "Sonnenbrille"} {accessories.glasses ? "✓" : "+"}
        </button>
      </div>
      <p>
        {userId
          ? en
            ? "Your accessories are saved with your account."
            : "Deine Accessoires werden mit deinem Konto gespeichert."
          : en
            ? "Your choice is saved on this device."
            : "Deine Auswahl wird auf diesem Gerät gespeichert."}
      </p>
    </fieldset>
  );
}
