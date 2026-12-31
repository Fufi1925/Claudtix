/** Address of the sky homepage while it is being tested next to the current one. */
export const HOME_SKY_PATH = "/neue-homepage";

export const HOME_GLASS_PATH = "/homepage-glas";

export function isSkyPreview(path: string) {
  return path === HOME_SKY_PATH || path === HOME_GLASS_PATH;
}
