/**
 * Lector de CSV para la importación de colaboradores. Corre en el navegador: el archivo no sale
 * de tu computadora hasta que confirmas, y entonces solo viajan las filas ya interpretadas.
 * Sin dependencias: acepta comas o punto y coma, comillas dobles y saltos de línea dentro de comillas.
 */

export const IMPORT_COLUMNS = [
  "employee_code",
  "full_name",
  "email",
  "branch",
  "job_title",
  "curp",
  "work_mode",
  "remote_days",
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export type ImportRow = Record<ImportColumn, string>;

export const MAX_IMPORT_ROWS = 500;

/** Nombres de columna aceptados (sin acentos ni mayúsculas) → columna interna. */
const HEADER_ALIASES: Record<string, ImportColumn> = {
  employee_code: "employee_code",
  codigo: "employee_code",
  "codigo del colaborador": "employee_code",
  "numero de empleado": "employee_code",
  num_empleado: "employee_code",
  full_name: "full_name",
  nombre: "full_name",
  "nombre completo": "full_name",
  email: "email",
  correo: "email",
  "correo electronico": "email",
  branch: "branch",
  sucursal: "branch",
  job_title: "job_title",
  puesto: "job_title",
  curp: "curp",
  work_mode: "work_mode",
  modalidad: "work_mode",
  remote_days: "remote_days",
  "dias remotos": "remote_days",
  "dias de teletrabajo": "remote_days",
};

const DAY_NUMBERS: Record<string, string> = {
  lunes: "1",
  lun: "1",
  martes: "2",
  mar: "2",
  miercoles: "3",
  mie: "3",
  jueves: "4",
  jue: "4",
  viernes: "5",
  vie: "5",
  sabado: "6",
  sab: "6",
  domingo: "7",
  dom: "7",
};

function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Parte el texto en filas de celdas. Detecta el separador (coma o punto y coma) por la primera línea. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Convierte "Lunes, Miércoles" o "1,3" en "1,3". Lo que no reconoce se deja igual para que el servidor lo reporte. */
export function normalizeRemoteDays(value: string): string {
  const parts = value
    .split(/[,;/\s]+(?:y\s+)?/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((p) => DAY_NUMBERS[plain(p)] ?? p).join(",");
}

export type ParsedImport =
  | { ok: true; rows: ImportRow[]; ignoredColumns: string[] }
  | { ok: false; error: string };

/** Interpreta el texto completo: encabezados obligatorios (código y nombre) y filas. */
export function parseImportText(text: string): ParsedImport {
  const table = parseCsv(text);
  if (table.length === 0) return { ok: false, error: "El archivo está vacío." };

  const [header = [], ...body] = table;
  const columnIndex = new Map<ImportColumn, number>();
  const ignored: string[] = [];
  header.forEach((h, i) => {
    const key = HEADER_ALIASES[plain(h)];
    if (key && !columnIndex.has(key)) columnIndex.set(key, i);
    else if (h.trim() !== "") ignored.push(h.trim());
  });

  if (!columnIndex.has("employee_code") || !columnIndex.has("full_name")) {
    return {
      ok: false,
      error: "Faltan columnas obligatorias: la primera fila debe incluir «codigo» y «nombre». Descarga la plantilla para ver el formato.",
    };
  }
  if (body.length === 0) return { ok: false, error: "El archivo solo tiene encabezados: agrega al menos un colaborador." };
  if (body.length > MAX_IMPORT_ROWS) {
    return { ok: false, error: `El archivo tiene ${body.length} filas; el máximo por carga es ${MAX_IMPORT_ROWS}. Divídelo en varios archivos.` };
  }

  const rows = body.map((cells) => {
    const out = {} as ImportRow;
    for (const col of IMPORT_COLUMNS) {
      const idx = columnIndex.get(col);
      out[col] = idx === undefined ? "" : (cells[idx] ?? "").trim();
    }
    out.remote_days = normalizeRemoteDays(out.remote_days);
    return out;
  });
  return { ok: true, rows, ignoredColumns: ignored };
}

/** Plantilla descargable: encabezados en español y dos filas de ejemplo. */
export const IMPORT_TEMPLATE = [
  "codigo,nombre,correo,sucursal,puesto,curp,modalidad,dias remotos",
  "E001,Ana López Pérez,ana@empresa.com,Matriz,Recepcionista,LOPA900101MGTPRN09,presencial,",
  'E002,Luis Gómez Ruiz,luis@empresa.com,Matriz,Analista,GORL880512HGTMZS05,híbrido,"miércoles,viernes"',
].join("\r\n");
