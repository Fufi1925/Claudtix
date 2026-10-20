/** Explicit no-accent values survive legacy text and INTEGER database columns. */
export const NO_COLOR = 'none';
export const NO_COLOR_NUMBER = -1;
export function colorHex(value: unknown, fallback = '#5865F2'): string | null {
  if (value === null || value === NO_COLOR || value === NO_COLOR_NUMBER) return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffff) return '#' + value.toString(16).padStart(6,'0').toUpperCase();
  if (typeof value === 'string' && /^#?[0-9a-f]{6}$/i.test(value)) return '#' + value.replace('#','').toUpperCase();
  return fallback;
}
export function colorNumber(value: unknown, fallback = 0x5865f2): number {
  const hex = colorHex(value, '#' + fallback.toString(16).padStart(6,'0'));
  return hex === null ? NO_COLOR_NUMBER : parseInt(hex.slice(1),16);
}
export function cssColor(value: unknown, fallback = '#5865F2'): string {
  return colorHex(value, fallback) ?? 'transparent';
}
export type HSV = { h: number; s: number; v: number };
export function hexToHsv(hex: string): HSV {
  const [r,g,b] = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255);
  const max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max-min;
  let h = 0;
  if (delta) h = max === r ? ((g-b)/delta)%6 : max === g ? (b-r)/delta+2 : (r-g)/delta+4;
  return {h:(h*60+360)%360,s:max === 0 ? 0 : delta/max,v:max};
}
export function hsvToHex({h,s,v}: HSV): string {
  const f = (n:number) => {const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');};
  return ('#'+f(5)+f(3)+f(1)).toUpperCase();
}
