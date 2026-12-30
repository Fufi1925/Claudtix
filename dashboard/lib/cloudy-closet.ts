import {
  CLOUDY_EXTRAS,
  CLOUDY_HATS,
  CLOUDY_OUTFITS,
  CLOUDY_SKINS,
  type CloudyLook,
} from "./cloudy-accessories";

export const CLOUDY_CLOSET_PATH = "/dashboard/cloudy";
/** The large figure is Cloudy himself there, so the roaming one stays away. */
export const isClosetPath = (pathname: string) => pathname.replace(/\/$/, "") === CLOUDY_CLOSET_PATH;

export type ClosetPart = "head" | "body" | "extras";
export type ClosetShelf = "hats" | "outfits" | "skins" | "extras";
export const CLOSET_PAGE = 6;
export const closetImage = (name: string) => `/images/cloudy-wardrobe/${name}.webp`;

export type ClosetItem = {
  key: string;
  label: readonly [string, string];
  /** null: the choice to wear nothing here. */
  image: string | null;
  worn: (look: CloudyLook) => boolean;
  wear: (look: CloudyLook) => CloudyLook;
};
export const CLOSET_ITEMS: Record<ClosetShelf, ClosetItem[]> = {
  hats: CLOUDY_HATS.map(({ id, label }) => ({
    key: id, label, image: id === "none" ? null : `thumb-hat-${id}`,
    worn: (look) => look.hat === id, wear: (look) => ({ ...look, hat: id }),
  })),
  outfits: CLOUDY_OUTFITS.map(({ id, label }) => ({
    key: id, label, image: id === "none" ? null : `thumb-outfit-${id}`,
    worn: (look) => look.outfit === id, wear: (look) => ({ ...look, outfit: id }),
  })),
  skins: CLOUDY_SKINS.map(({ id, label }) => ({
    key: id, label, image: `thumb-skin-${id}`,
    worn: (look) => look.skin === id, wear: (look) => ({ ...look, skin: id }),
  })),
  extras: CLOUDY_EXTRAS.map(({ id, label }) => ({
    key: id, label, image: `thumb-extra-${id}`,
    worn: (look) => look[id], wear: (look) => ({ ...look, [id]: !look[id] }),
  })),
};
/** The page which shows what Cloudy is wearing right now. */
export function closetPage(shelf: ClosetShelf, look: CloudyLook): number {
  return Math.max(0, Math.floor(CLOSET_ITEMS[shelf].findIndex((item) => item.worn(look)) / CLOSET_PAGE));
}
/** Back to front. Every layer was rendered from the same camera. */
export function closetLayers(look: CloudyLook): { slot: string; name: string }[] {
  return [
    { slot: "skin", name: `skin-${look.skin}` },
    ...(look.outfit === "none" ? [] : [{ slot: "outfit", name: `outfit-${look.outfit}` }]),
    { slot: "hands", name: `hands-${look.skin}` },
    { slot: "face", name: "" },
    ...(look.moustache ? [{ slot: "moustache", name: "extra-moustache" }] : []),
    ...(look.glasses ? [{ slot: "glasses", name: "extra-glasses" }] : []),
    ...(look.bow ? [{ slot: "bow", name: "extra-bow" }] : []),
    ...(look.hat === "none" ? [] : [{ slot: "hat", name: `hat-${look.hat}` }]),
    ...(look.balloon ? [{ slot: "balloon", name: "extra-balloon" }] : []),
  ];
}
