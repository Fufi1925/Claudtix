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
