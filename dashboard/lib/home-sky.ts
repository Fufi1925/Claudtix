/** Address of the sky homepage while it is being tested next to the current one. */
export const HOME_SKY_PATH = "/neue-homepage";

export const HOME_GLASS_PATH = "/homepage-glas";

export const HOME_GLASS_BACKUP_PATH = "/newhomepage.back";

export function isGlassPreview(path: string) {
  return path === HOME_GLASS_PATH || path === HOME_GLASS_BACKUP_PATH;
}

export function isSkyPreview(path: string) {
  return path === HOME_SKY_PATH || isGlassPreview(path);
}
