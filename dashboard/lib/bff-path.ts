/**
 * Pfadsegmente des Bot-Proxys.
 *
 * Next dekodiert `%2F` und `%2e` innerhalb eines Segments. Die Rechteprüfung
 * sah dadurch `["premium", "me", "../accounts"]`, während `new URL()` daraus
 * `/premium/accounts` machte: geprüft wurde ein anderer Pfad als aufgerufen.
 *
 * Deshalb gilt hier: ein Segment wird entweder unverändert zu genau einem
 * Segment der Zieladresse oder abgelehnt. Auch ein verbliebenes `%` fällt
 * darunter, denn der Bot dekodiert ein zweites Mal (`ac%63ounts`).
 */
export function validProxySegments(segments: string[]): boolean {
  return segments.every(segment =>
    segment !== "" && segment !== "." && segment !== ".." &&
    !/[\/\\?#%\u0000-\u001f\u007f]/.test(segment));
}

/** Nur mit geprüften Segmenten aufrufen. Jedes Segment wird einzeln kodiert. */
export function proxyPath(segments: string[]): string {
  return segments.map(encodeURIComponent).join("/");
}
