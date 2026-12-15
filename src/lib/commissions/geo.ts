/**
 * Lectura de coordenadas escritas o pegadas por la persona (solo en el navegador, sin red).
 * Acepta «19.4326, -99.1332», enlaces largos de Google Maps (@lat,lng · !3dlat!4dlng · q=lat,lng)
 * y enlaces de OpenStreetMap (mlat/mlon o #map=z/lat/lng). Los enlaces cortos
 * (maps.app.goo.gl) no se pueden leer sin abrirlos, así que se avisa.
 */
export type ParsedPoint = { lat: string; lng: string };

export type ParseResult =
  | { kind: "point"; point: ParsedPoint }
  | { kind: "short_link" }
  | { kind: "text" };

const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";

function toPoint(a: string, b: string): ParsedPoint | null {
  const lat = Number(a);
  const lng = Number(b);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: lat.toFixed(6), lng: lng.toFixed(6) };
}

const PATTERNS: RegExp[] = [
  new RegExp(`!3d${NUM}!4d${NUM}`), // pin exacto de un lugar en Google Maps
  new RegExp(`[?&](?:q|ll|query|destination|center)=${NUM}(?:,|%2C)\\s*${NUM}`, "i"),
  new RegExp(`[?&]mlat=${NUM}&mlon=${NUM}`, "i"), // OpenStreetMap
  new RegExp(`#map=\\d{1,2}/${NUM}/${NUM}`), // OpenStreetMap (centro del mapa)
  new RegExp(`@${NUM},${NUM}`), // centro de la vista en Google Maps
];

const PLAIN = new RegExp(`^\\s*${NUM}\\s*[,;\\s]\\s*${NUM}\\s*$`);

export function parseCoordinates(input: string): ParseResult {
  const text = input.trim();
  if (!text) return { kind: "text" };
  const plain = PLAIN.exec(text);
  if (plain) {
    const point = toPoint(plain[1]!, plain[2]!);
    if (point) return { kind: "point", point };
  }
  if (/^https?:\/\//i.test(text)) {
    for (const pattern of PATTERNS) {
      const m = pattern.exec(text);
      const point = m ? toPoint(m[1]!, m[2]!) : null;
      if (point) return { kind: "point", point };
    }
    if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\b/i.test(text)) return { kind: "short_link" };
  }
  return { kind: "text" };
}

/** Nombre corto sugerido a partir de la etiqueta completa de un resultado de búsqueda. */
export function suggestDestinationName(label: string): string {
  const first = label.split(",")[0]?.trim() ?? "";
  return first.slice(0, 80);
}

/**
 * Aviso (no bloqueante) cuando la longitud es positiva en una zona horaria de América:
 * casi siempre es un signo menos que faltó y el punto caería en Asia.
 * La validez del registro sigue decidiéndola el servidor.
 */
export function longitudeLooksMissingMinus(timezone: string, lng: string): boolean {
  if (!timezone.startsWith("America/")) return false;
  const value = Number(lng.trim().replace(",", "."));
  return lng.trim() !== "" && Number.isFinite(value) && value > 0;
}
