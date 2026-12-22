import { z } from "zod";

const ROLES = ["admin", "supervisor", "collaborator"] as const;
const METHODS = ["gps", "qr", "gps_qr"] as const;

export const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  collaborator: "Colaborador",
};

export const METHOD_LABELS: Record<(typeof METHODS)[number], string> = {
  gps: "GPS",
  qr: "QR",
  gps_qr: "GPS + QR",
};

const emptyToNull = (v: unknown) =>
  v === undefined || (typeof v === "string" && v.trim() === "") ? null : v;

const optionalText = (max: number, label: string) =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(max, { error: `${label}: máximo ${max} caracteres.` })
      .nullable(),
  );

const requiredText = (min: number, max: number, label: string) =>
  z
    .string({ error: `Escribe ${label}.` })
    .trim()
    .min(min, { error: `Escribe ${label}.` })
    .max(max, { error: `Máximo ${max} caracteres.` });

const uuid = (msg: string) => z.uuid({ error: msg });

const timezone = z
  .string()
  .regex(/^[A-Za-z_]+(\/[A-Za-z_+-]+){1,2}$/, { error: "Zona horaria inválida." });

export const branchSchema = z.object({
  name: requiredText(2, 120, "el nombre de la sucursal"),
  address: optionalText(200, "Dirección"),
  timezone: z.preprocess(emptyToNull, timezone.nullable()),
  registrationMethod: z.preprocess(emptyToNull, z.enum(METHODS).nullable()),
});

const coordinate = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `Escribe la ${label}.` })
    .min(min, { error: `La ${label} debe estar entre ${min} y ${max}.` })
    .max(max, { error: `La ${label} debe estar entre ${min} y ${max}.` });

export const geofenceSchema = z.object({
  centerLat: coordinate(-90, 90, "latitud"),
  centerLng: coordinate(-180, 180, "longitud"),
  radiusM: z.coerce
    .number({ error: "Escribe el radio." })
    .int({ error: "El radio debe ser un número entero de metros." })
    .min(10, { error: "El radio debe estar entre 10 y 5000 m." })
    .max(5000, { error: "El radio debe estar entre 10 y 5000 m." }),
});

export const WORK_MODES = ["onsite", "hybrid", "remote"] as const;
export const WORK_MODE_LABELS: Record<(typeof WORK_MODES)[number], string> = {
  onsite: "Presencial",
  hybrid: "Híbrido",
  remote: "Teletrabajo",
};
/** 1 = lunes … 7 = domingo (igual que la base de datos). */
export const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

const CURP_RE =
  /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HMX](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$/;

export const remoteDaysSchema = z
  .array(z.coerce.number().int().min(1).max(7))
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

export const employeeSchema = z.object({
  employeeCode: requiredText(1, 40, "el número de empleado"),
  fullName: requiredText(2, 160, "el nombre"),
  email: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim().toLowerCase()) : v),
    z.email({ error: "Escribe un correo válido." }).nullable(),
  ),
  branchId: uuid("Elige una sucursal."),
  // Datos de identificación laboral (reporte de jornada). La base de datos vuelve a validarlos.
  curp: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim().toUpperCase()) : emptyToNull(v)),
    z.string().regex(CURP_RE, { error: "La CURP no tiene un formato válido (18 caracteres)." }).nullable(),
  ),
  jobTitle: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .min(2, { error: "El puesto debe tener al menos 2 caracteres." })
      .max(120, { error: "Puesto: máximo 120 caracteres." })
      .nullable(),
  ),
  workMode: z.preprocess((v) => (v === undefined || v === "" ? "onsite" : v), z.enum(WORK_MODES, { error: "Elige la modalidad." })),
});

const roleFields = {
  role: z.enum(ROLES, { error: "Elige un rol." }),
  scopeBranchId: z.preprocess(emptyToNull, uuid("Sucursal inválida.").nullable()),
};

function scopeRule<T extends { role: string; scopeBranchId: string | null }>(d: T) {
  return d.role === "supervisor" || d.scopeBranchId === null;
}
const scopeIssue = {
  path: ["scopeBranchId"],
  error: "Solo un supervisor puede limitarse a una sucursal.",
};

export const roleSchema = z.object(roleFields).refine(scopeRule, scopeIssue);

export const invitationRequestSchema = z
  .object({ employeeId: uuid("Colaborador inválido."), ...roleFields })
  .refine(scopeRule, scopeIssue);

export type InvitationRequest = z.infer<typeof invitationRequestSchema>;

/** Filtros de /personal (vienen de la URL). */
export const staffFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  sucursal: z.uuid().optional().catch(undefined),
  estado: z.enum(["activos", "baja", "todos"]).catch("activos"),
  pagina: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type StaffFilters = z.infer<typeof staffFiltersSchema>;
export const STAFF_PAGE_SIZE = 20;

const intRange = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `Escribe ${label}.` })
    .int({ error: `${label}: usa un número entero.` })
    .min(min, { error: `${label}: entre ${min} y ${max}.` })
    .max(max, { error: `${label}: entre ${min} y ${max}.` });

/** Reglas de registro de la empresa (Doc 05: rangos de los CHECK de `companies`). */
export const registrationRulesSchema = z.object({
  registrationMethod: z.enum(METHODS, { error: "Elige un método." }),
  qrTtlSeconds: intRange(15, 3600, "La vigencia del QR"),
  gpsMaxAccuracyM: intRange(5, 1000, "La precisión máxima"),
  gpsToleranceM: intRange(0, 500, "La tolerancia"),
});
