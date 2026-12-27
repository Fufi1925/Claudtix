/** Stable IDs shared by the wardrobe and the single animated Cloudy face. */
export const CLOUDY_SKINS = [
  { id: "classic", label: ["Wolkenweiß", "Cloud white"] },
  { id: "dawn", label: ["Morgenrot", "Dawn"] },
  { id: "candy", label: ["Zuckerwatte", "Candyfloss"] },
  { id: "lavender", label: ["Lavendel", "Lavender"] },
  { id: "sky", label: ["Himmelblau", "Sky blue"] },
  { id: "mint", label: ["Minze", "Mint"] },
  { id: "gold", label: ["Goldstunde", "Golden hour"] },
  { id: "night", label: ["Sternennacht", "Starry night"] },
] as const;
export type CloudySkin = (typeof CLOUDY_SKINS)[number]["id"];
export function isCloudySkin(value: unknown): value is CloudySkin {
  return CLOUDY_SKINS.some((item) => item.id === value);
}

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
  { id: "sprout", label: ["Keimling", "Sprout"] },
  { id: "graduate", label: ["Doktorhut", "Graduation cap"] },
  { id: "cowboy", label: ["Cowboyhut", "Cowboy hat"] },
  { id: "viking", label: ["Wikingerhelm", "Viking helmet"] },
  { id: "mushroom", label: ["Pilzhut", "Mushroom cap"] },
] as const;
export type CloudyHat = (typeof CLOUDY_HATS)[number]["id"];
export function isCloudyHat(value: unknown): value is CloudyHat {
  return CLOUDY_HATS.some((item) => item.id === value);
}

/** Clothing occupies its own slot, so changing a hat never removes an outfit. */
export const CLOUDY_OUTFITS = [
  { id: "none", label: ["Ohne Kleidung", "No outfit"] },
  { id: "scarf", label: ["Kuschelschal", "Cosy scarf"] },
  { id: "sweater", label: ["Sternenpulli", "Star sweater"] },
  { id: "hoodie", label: ["Wolken-Hoodie", "Cloud hoodie"] },
  { id: "raincoat", label: ["Regenmantel", "Raincoat"] },
  { id: "cape", label: ["Heldencape", "Hero cape"] },
  { id: "overalls", label: ["Latzhose", "Overalls"] },
  { id: "sailor", label: ["Matrose", "Sailor collar"] },
  { id: "vest", label: ["Safariweste", "Adventure vest"] },
  { id: "poncho", label: ["Bunter Poncho", "Patterned poncho"] },
  { id: "astronaut", label: ["Raumanzug", "Space suit"] },
  { id: "apron", label: ["Küchenschürze", "Kitchen apron"] },
  { id: "rainbow", label: ["Regenbogen", "Rainbow sash"] },
  { id: "wings", label: ["Flügel", "Wings"] },
  { id: "robe", label: ["Zauberrobe", "Wizard robe"] },
  { id: "tuxedo", label: ["Smoking", "Tuxedo"] },
  { id: "dino", label: ["Dino-Kostüm", "Dino costume"] },
  { id: "swimring", label: ["Schwimmring", "Swim ring"] },
] as const;
export type CloudyOutfit = (typeof CLOUDY_OUTFITS)[number]["id"];
export function isCloudyOutfit(value: unknown): value is CloudyOutfit {
  return CLOUDY_OUTFITS.some((item) => item.id === value);
}

export type CloudyLook = {
  skin: CloudySkin;
  hat: CloudyHat;
  outfit: CloudyOutfit;
  bow: boolean;
  glasses: boolean;
  moustache: boolean;
  balloon: boolean;
};
export const CLOUDY_EXTRAS = [
  { id: "bow", label: ["Schleife", "Bow"] },
  { id: "glasses", label: ["Sonnenbrille", "Sunglasses"] },
  { id: "moustache", label: ["Schnurrbart", "Moustache"] },
  { id: "balloon", label: ["Luftballon", "Balloon"] },
] as const;
export const CLOUDY_PLAIN_LOOK: CloudyLook = {
  skin: "classic",
  hat: "none",
  outfit: "none",
  bow: false,
  glasses: false,
  moustache: false,
  balloon: false,
};
/** What everybody sees until they choose a look of their own. */
export const CLOUDY_DEFAULT_LOOK: CloudyLook = {
  ...CLOUDY_PLAIN_LOOK,
  skin: "sky",
  hat: "sprout",
};
export function sameCloudyLook(a: CloudyLook, b: CloudyLook): boolean {
  return (Object.keys(CLOUDY_PLAIN_LOOK) as (keyof CloudyLook)[]).every(
    (part) => a[part] === b[part],
  );
}
/** A complete outfit by chance. Colour and hat always differ from the last one. */
export function randomCloudyLook(
  previous: CloudyLook,
  random: () => number = Math.random,
): CloudyLook {
  const pick = <T extends string>(list: readonly { id: T }[], not: T): T => {
    const choices = list.filter((item) => item.id !== not);
    return choices[Math.floor(random() * choices.length)].id;
  };
  const look: CloudyLook = {
    ...CLOUDY_PLAIN_LOOK,
    skin: pick(CLOUDY_SKINS, previous.skin),
    hat: pick(CLOUDY_HATS.filter((item) => item.id !== "none"), previous.hat),
    // Now and then Cloudy goes without clothes, so hat and colour stand out.
    outfit: random() < 0.15 ? "none" : pick(CLOUDY_OUTFITS.filter((item) => item.id !== "none"), previous.outfit),
  };
  // One extra at most: more would hide the face.
  const extra = Math.floor(random() * CLOUDY_EXTRAS.length * 2);
  if (extra < CLOUDY_EXTRAS.length) look[CLOUDY_EXTRAS[extra].id] = true;
  return look;
}
/** Old caches only contain hat/bow/glasses. Ignore malformed saved values. */
export function normalizeCloudyAccessories(value: unknown): CloudyLook {
  const look =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    skin: isCloudySkin(look.skin) ? look.skin : "classic",
    hat: isCloudyHat(look.hat) ? look.hat : "none",
    outfit: isCloudyOutfit(look.outfit) ? look.outfit : "none",
    bow: look.bow === true,
    glasses: look.glasses === true,
    moustache: look.moustache === true,
    balloon: look.balloon === true,
  };
}

const RECENT_HATS = ["sprout", "graduate", "cowboy", "viking", "mushroom"];
const RECENT_OUTFITS = ["wings", "robe", "tuxedo", "dino", "swimring"];
/**
 * The website and the bot are released separately. A bot which does not know the
 * newest looks rejects the whole update, so this is the part it always accepts.
 */
export function legacyCloudyLook(look: CloudyLook): Omit<CloudyLook, "skin" | "moustache" | "balloon"> {
  return {
    hat: RECENT_HATS.includes(look.hat) ? "none" : look.hat,
    outfit: RECENT_OUTFITS.includes(look.outfit) ? "none" : look.outfit,
    bow: look.bow,
    glasses: look.glasses,
  };
}
