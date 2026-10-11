/** Stable IDs shared by the wardrobe and the single animated Cloudy face. */
export const CLOUDY_HATS = [
  { id: "none", label: ["Ohne Hut", "No hat"] },
  { id: "cap", label: ["Blaue Kappe", "Blue cap"] },
  { id: "party", label: ["Partyhut", "Party hat"] },
  { id: "top", label: ["Zylinder", "Top hat"] },
  { id: "beanie", label: ["Bommelmütze", "Beanie"] },
  { id: "beret", label: ["Baskenmütze", "Beret"] },
  { id: "crown", label: ["Sternenkrone", "Star crown"] },
  { id: "flower", label: ["Blumenkranz", "Flower crown"] },
  { id: "wizard", label: ["Zauberhut", "Wizard hat"] },
  { id: "pirate", label: ["Piratenhut", "Pirate hat"] },
  { id: "headphones", label: ["Kopfhörer", "Headphones"] },
  { id: "halo", label: ["Heiligenschein", "Halo"] },
  { id: "bunny", label: ["Hasenohren", "Bunny ears"] },
  { id: "cat", label: ["Katzenohren", "Cat ears"] },
  { id: "chef", label: ["Kochmütze", "Chef hat"] },
  { id: "explorer", label: ["Abenteuerhut", "Explorer hat"] },
] as const;
export type CloudyHat = (typeof CLOUDY_HATS)[number]["id"];
export function isCloudyHat(value: unknown): value is CloudyHat {
  return CLOUDY_HATS.some((item) => item.id === value);
}

/** Clothing occupies its own slot, so changing a hat never removes an outfit. */
export const CLOUDY_OUTFITS = [
  { id: "none", label: ["Ohne Kleidung", "No outfit"] },
  { id: "scarf", label: ["Kuschelschal", "Cosy scarf"] },
  { id: "sweater", label: ["Sternenpullover", "Star sweater"] },
  { id: "hoodie", label: ["Wolken-Hoodie", "Cloud hoodie"] },
  { id: "raincoat", label: ["Regenmantel", "Raincoat"] },
  { id: "cape", label: ["Superheldenumhang", "Hero cape"] },
  { id: "overalls", label: ["Latzhose", "Overalls"] },
  { id: "sailor", label: ["Matrosenkragen", "Sailor collar"] },
  { id: "vest", label: ["Abenteuerweste", "Adventure vest"] },
  { id: "poncho", label: ["Gemusterter Poncho", "Patterned poncho"] },
  { id: "astronaut", label: ["Raumanzug", "Space suit"] },
  { id: "apron", label: ["Küchenschürze", "Kitchen apron"] },
  { id: "rainbow", label: ["Regenbogenband", "Rainbow sash"] },
] as const;
export type CloudyOutfit = (typeof CLOUDY_OUTFITS)[number]["id"];
export function isCloudyOutfit(value: unknown): value is CloudyOutfit {
  return CLOUDY_OUTFITS.some((item) => item.id === value);
}

/** Old caches only contain hat/bow/glasses. Ignore malformed saved values. */
export function normalizeCloudyAccessories(value: unknown): {
  hat: CloudyHat;
  outfit: CloudyOutfit;
  bow: boolean;
  glasses: boolean;
} {
  const look =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    hat: isCloudyHat(look.hat) ? look.hat : "none",
    outfit: isCloudyOutfit(look.outfit) ? look.outfit : "none",
    bow: look.bow === true,
    glasses: look.glasses === true,
  };
}
