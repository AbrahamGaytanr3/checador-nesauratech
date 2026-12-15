export type LegalBlock =
  | { t: "p"; text: string }
  | { t: "h2"; text: string }
  | { t: "h3"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] };

export type LegalDoc = {
  title: string;
  /** Líneas bajo el título: nombre del servicio y versión. La primera es la marca y no se muestra. */
  intro: string[];
  blocks: LegalBlock[];
};
