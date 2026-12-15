/**
 * Variantes de una dirección escrita «como sale en Google Maps» para buscarla en OpenStreetMap.
 * Nominatim es estricto: una colonia, un código postal o una abreviatura que no coincida hace que
 * no devuelva nada. Se prueba de lo más exacto a lo más general y se avisa qué tan aproximado es.
 */
export type QueryLevel = "exact" | "street" | "zone";
export type QueryVariant = { q: string; level: QueryLevel };

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bav\.?(?=\s)/gi, "Avenida"],
  [/\bblvd\.?(?=\s)/gi, "Boulevard"],
  [/\bcalz\.?(?=\s)/gi, "Calzada"],
  [/\bprol\.?(?=\s)/gi, "Prolongación"],
  [/\bcd\.?(?=\s)/gi, "Ciudad"],
  [/\bcdmx\b\.?/gi, "Ciudad de México"],
  [/\bgto\.?/gi, "Guanajuato"],
  [/\bqro\.?/gi, "Querétaro"],
  [/\bjal\.?/gi, "Jalisco"],
  [/\bags\.?/gi, "Aguascalientes"],
  [/\bchih\.?/gi, "Chihuahua"],
  [/\bmich\.?/gi, "Michoacán"],
  [/\bn\.?\s?l\.?(?=$|,)/gi, "Nuevo León"],
  [/\bedomex\b\.?/gi, "Estado de México"],
  [/\bslp\b\.?/gi, "San Luis Potosí"],
];

const NEIGHBORHOOD = /^(col\.?|colonia|fracc\.?|fraccionamiento|barrio|ejido|unidad habitacional|u\.?\s?h\.?)\s/i;
const HOUSE_NUMBER = /\s*(?:#|n[uú]m\.?|no\.?|n[uú]mero)?\s*\d+\s?[a-z]?(?:\s?-\s?\d+)?\s*$/i;

function cleanParts(input: string): string[] {
  let text = input.replace(/\s+/g, " ").trim();
  text = text.replace(/\b(c\.?\s?p\.?\s*)?\d{5}\b/gi, ""); // código postal
  for (const [re, full] of ABBREVIATIONS) text = text.replace(re, full);
  return text
    .split(",")
    .map((p) => p.trim().replace(/^[-–\s]+|[-–\s]+$/g, ""))
    .filter((p) => p && !/^m[eé]xico$/i.test(p));
}

export function hasHouseNumber(query: string): boolean {
  const first = query.split(",")[0] ?? "";
  return /\d/.test(first);
}

export function buildQueryVariants(query: string): QueryVariant[] {
  const original = query.replace(/\s+/g, " ").trim();
  const parts = cleanParts(original);
  const out: QueryVariant[] = [{ q: original, level: "exact" }];
  if (parts.length === 0) return out;

  const street = parts[0]!;
  const rest = parts.slice(1).filter((p) => !NEIGHBORHOOD.test(p));
  // Ciudad y estado suelen ser las dos últimas partes (sin colonia ni código postal).
  const place = rest.slice(-2);

  out.push({ q: parts.join(", "), level: "exact" });
  out.push({ q: [street, ...place].join(", "), level: "exact" });
  const streetOnly = street.replace(HOUSE_NUMBER, "").trim();
  if (streetOnly && streetOnly !== street) out.push({ q: [streetOnly, ...place].join(", "), level: "street" });
  if (place.length > 0 && parts.length >= 3) out.push({ q: place.join(", "), level: "zone" });

  const seen = new Set<string>();
  return out.filter((v) => {
    const key = v.q.toLowerCase();
    if (!v.q || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
