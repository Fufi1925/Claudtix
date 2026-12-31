import {
  CLOUDY_EXTRAS, CLOUDY_HATS, CLOUDY_OUTFITS, CLOUDY_SKINS,
  isCloudyHat, isCloudyOutfit, isCloudySkin, type CloudyLook,
} from "./cloudy-accessories";

export type SavedOutfit = {
  id: string;
  revision: number;
  name: string;
  favorite: boolean;
  look: CloudyLook;
};
export type OutfitGallery = { outfits: SavedOutfit[]; limit: number };
export type OutfitChange =
  | { op: "create"; name: string; look: CloudyLook }
  | { op: "edit"; id: string; revision: number; name: string; look: CloudyLook }
  | { op: "favorite"; id: string; revision: number; favorite: boolean }
  | { op: "delete"; id: string; revision: number };

/** A portable snapshot of public catalogue IDs. Never include the name, account or database key.
 * Version 1 flags, in order: bow, glasses, moustache, balloon. */
export function outfitCode(look: CloudyLook): string {
  const extras = Number(look.bow) + 2 * Number(look.glasses) + 4 * Number(look.moustache) + 8 * Number(look.balloon);
  return `CT1-${look.skin}-${look.hat}-${look.outfit}-${extras.toString(16)}`.toUpperCase();
}

export function parseOutfitCode(input: string): CloudyLook | null {
  if (input.length > 80) return null;
  const match = /^ct1-([a-z]+)-([a-z]+)-([a-z]+)-([0-9a-f])$/.exec(input.trim().toLowerCase());
  if (!match) return null;
  const [, skin, hat, outfit, bits] = match;
  if (!isCloudySkin(skin) || !isCloudyHat(hat) || !isCloudyOutfit(outfit)) return null;
  const extra = parseInt(bits, 16);
  return { skin, hat, outfit, bow: !!(extra & 1), glasses: !!(extra & 2), moustache: !!(extra & 4), balloon: !!(extra & 8) };
}

export function describeLook(look: CloudyLook, lang: 0 | 1) {
  return [
    CLOUDY_SKINS.find(item => item.id === look.skin)?.label[lang],
    look.hat !== "none" && CLOUDY_HATS.find(item => item.id === look.hat)?.label[lang],
    look.outfit !== "none" && CLOUDY_OUTFITS.find(item => item.id === look.outfit)?.label[lang],
    ...CLOUDY_EXTRAS.filter(item => look[item.id]).map(item => item.label[lang]),
  ].filter(Boolean).join(" · ");
}
