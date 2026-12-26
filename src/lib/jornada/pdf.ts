import { dateText, hhmm, incidentText, minutesText, MODALITY_LABELS, ORIGIN_LABELS, preambleLines, type ExportDoc } from "./export";

/**
 * Generador de PDF mínimo y sin dependencias: texto en Helvetica (estándar, sin incrustar fuentes),
 * hoja A4 horizontal, encabezado repetido en cada página y numeración. Suficiente para entregar el
 * registro de jornada; no pretende ser un motor de maquetación.
 */

const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 28;
const FONT = 7;
const LINE = 10.5;

type Col = { title: string; width: number; right?: boolean };
const COLS: Col[] = [
  { title: "Fecha", width: 48 },
  { title: "Centro de trabajo", width: 104 },
  { title: "Entrada", width: 38 },
  { title: "Descanso", width: 64 },
  { title: "Salida", width: 38 },
  { title: "Trabajado", width: 50, right: true },
  { title: "Ordinario", width: 50, right: true },
  { title: "Extra", width: 40, right: true },
  { title: "Retardo", width: 46, right: true },
  { title: " Modalidad", width: 62 },
  { title: "Origen", width: 96 },
  { title: "Incidencias / correcciones", width: 150 },
];

/** Caracteres fuera de Latin-1 que sí existen en WinAnsi; el resto se reemplaza por "?". */
const WIN_ANSI: Record<number, number> = {
  0x2013: 0x96,
  0x2014: 0x97,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2026: 0x85,
  0x20ac: 0x80,
};

function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 63;
    if (code < 32) out += " ";
    else if (code < 256) out += String.fromCharCode(code);
    else out += String.fromCharCode(WIN_ANSI[code] ?? 63);
  }
  return out;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/** Ancho aproximado en puntos (Helvetica ≈ 0.52 em de promedio; conservador para no desbordar). */
const approxWidth = (s: string, size: number) => s.length * size * 0.54;

function fit(text: string, width: number, size: number): string {
  const max = Math.max(1, Math.floor((width - 3) / (size * 0.54)));
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}.`;
}

type Op = { x: number; y: number; text: string; bold?: boolean; size?: number };

class Page {
  ops: Op[] = [];
  lines: string[] = [];
  text(x: number, y: number, text: string, bold = false, size = FONT) {
    this.ops.push({ x, y, text, bold, size });
  }
  rule(y: number) {
    this.lines.push(`${MARGIN} ${y} m ${PAGE_W - MARGIN} ${y} l S`);
  }
  stream(): string {
    const parts = ["0.5 w 0.7 G"];
    parts.push(...this.lines);
    parts.push("0 g");
    for (const o of this.ops) {
      parts.push(`BT /${o.bold ? "F2" : "F1"} ${o.size ?? FONT} Tf ${o.x.toFixed(2)} ${o.y.toFixed(2)} Td (${esc(toWinAnsi(o.text))}) Tj ET`);
    }
    return parts.join("\n");
  }
}

export function buildJornadaPdf(doc: ExportDoc): Uint8Array {
  const pages: Page[] = [];
  let page = new Page();
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    pages.push(page);
    page = new Page();
    y = PAGE_H - MARGIN;
  };
  const ensure = (needed: number) => {
    if (y - needed < MARGIN + 14) newPage();
  };
  const header = () => {
    let x = MARGIN;
    for (const c of COLS) {
      const tx = c.right ? x + c.width - 3 - approxWidth(c.title, FONT) : x;
      page.text(tx, y, fit(c.title, c.width, FONT), true);
      x += c.width;
    }
    y -= 3;
    page.rule(y);
    y -= LINE;
  };

  // Encabezado general
  const lines = preambleLines(doc);
  page.text(MARGIN, y, lines[0] ?? "Registro de jornada", true, 12);
  y -= 16;
  for (const l of lines.slice(1)) {
    // El hash y los avisos pueden ser largos: se parten para que no se salgan de la hoja.
    const maxChars = Math.floor((PAGE_W - MARGIN * 2) / (FONT * 0.54));
    for (let i = 0; i < l.length; i += maxChars) {
      ensure(LINE);
      page.text(MARGIN, y, l.slice(i, i + maxChars), l.startsWith("AVISO"));
      y -= LINE;
    }
  }
  y -= 6;

  if (doc.trabajadores.length === 0) {
    page.text(MARGIN, y, "Sin registros en el periodo.");
  }

  for (const w of doc.trabajadores) {
    ensure(LINE * 4);
    const t = w.totales;
    page.text(
      MARGIN,
      y,
      `${w.nombre} (${w.codigo})  ·  CURP: ${w.curp ?? "sin capturar"}  ·  Puesto: ${w.puesto ?? "sin capturar"}`,
      true,
      8,
    );
    y -= LINE + 1;
    page.text(
      MARGIN,
      y,
      `Totales: ${t.dias} días · ${minutesText(t.min_trabajados)} trabajadas · ${minutesText(t.min_ordinarios)} ordinarias · ${minutesText(t.min_extra)} extra · ${t.retardos} retardos`,
    );
    y -= LINE + 2;
    header();

    for (const r of w.registros) {
      if (y - LINE < MARGIN + 14) {
        newPage();
        page.text(MARGIN, y, `${w.nombre} (${w.codigo}) — continuación`, true, 8);
        y -= LINE + 2;
        header();
      }
      const rest = [incidentText(r.incidencias), r.correcciones ? `${r.correcciones} corrección(es)` : ""].filter(Boolean).join(" · ");
      const cells = [
        dateText(r.fecha),
        r.centro_trabajo ?? "",
        hhmm(r.inicio_local),
        r.descanso_inicio_local ? `${hhmm(r.descanso_inicio_local)}–${hhmm(r.descanso_fin_local) || "?"}` : "",
        hhmm(r.fin_local),
        minutesText(r.min_trabajados),
        minutesText(r.min_ordinarios),
        minutesText(r.min_extra),
        r.min_retardo ? `${r.min_retardo} min` : "",
        ` ${MODALITY_LABELS[r.modalidad ?? ""] ?? r.modalidad ?? ""}`,
        ORIGIN_LABELS[r.origen ?? ""] ?? r.origen ?? "",
        rest,
      ];
      let x = MARGIN;
      cells.forEach((cell, i) => {
        const c = COLS[i]!;
        const shown = fit(cell, c.width, FONT);
        page.text(c.right ? x + c.width - 3 - approxWidth(shown, FONT) : x, y, shown);
        x += c.width;
      });
      y -= LINE;
    }
    y -= 8;
  }
  pages.push(page);

  // Pie de página con numeración (se agrega al final, cuando ya se conoce el total).
  pages.forEach((p, i) => {
    p.text(MARGIN, 14, `Registro electrónico de la jornada · ${doc.integridad.hash.slice(0, 16)}…`, false, 6);
    const label = `Página ${i + 1} de ${pages.length}`;
    p.text(PAGE_W - MARGIN - approxWidth(label, 6), 14, label, false, 6);
  });

  // ── Estructura del archivo: 1 catálogo, 2 páginas, 3 y 4 fuentes, luego (página, contenido) por hoja.
  const objects: string[] = [];
  const pageObjIds = pages.map((_, i) => 5 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  pages.forEach((p, i) => {
    const pid = 5 + i * 2;
    const content = p.stream();
    objects[pid] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pid + 1} 0 R >>`;
    objects[pid + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;

  // Cada carácter ya es un byte (0–255): latin1 conserva los offsets del xref.
  return Uint8Array.from(Buffer.from(out, "latin1"));
}
