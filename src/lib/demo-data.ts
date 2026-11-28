/**
 * DATOS DE EJEMPLO — SOLO ETAPA 2 (esqueleto visual).
 * PENDIENTE: cada pantalla debe dejar de importar este archivo cuando se conecte a Supabase
 * (etapas 4 a 6). Al final de la etapa 6 este archivo debe eliminarse.
 */

export const DEMO_NOTICE =
  "Datos de ejemplo: esta pantalla se conectará a la base de datos en una etapa posterior.";

export const demoCompany = { name: "Empresa Demo S.A. de C.V.", method: "GPS + QR" } as const;

export const demoBranches = [
  {
    id: "b1",
    name: "Matriz León",
    address: "Blvd. Adolfo López Mateos 1000, León, Gto.",
    method: "Usa el de la empresa",
    status: "Activa",
    geofence: "Radio 100 m",
  },
  {
    id: "b2",
    name: "Sucursal Silao",
    address: "Carretera Silao–León km 3, Silao, Gto.",
    method: "QR",
    status: "Activa",
    geofence: "Radio 150 m",
  },
] as const;

export const demoCollaborator = {
  name: "Ana Martínez",
  code: "A-001",
  branch: "Matriz León",
  method: "GPS + QR",
  role: "Colaborador",
  email: "ana.martinez@empresademo.mx",
  schedule: "Lunes a viernes, 08:00 – 17:00 (tolerancia 10 min)",
} as const;

export type DemoStatus =
  "Trabajando" | "En descanso" | "Salida registrada" | "Sin registro" | "Retardo";

export const demoToday: Array<{
  name: string;
  schedule: string;
  checkIn: string | null;
  status: DemoStatus;
  method: string;
}> = [
  {
    name: "Ana Martínez",
    schedule: "08:00 – 17:00",
    checkIn: "07:56",
    status: "Trabajando",
    method: "GPS + QR",
  },
  {
    name: "Luis Hernández",
    schedule: "08:00 – 17:00",
    checkIn: "08:14",
    status: "Retardo",
    method: "GPS",
  },
  {
    name: "María López",
    schedule: "09:00 – 18:00",
    checkIn: "08:58",
    status: "En descanso",
    method: "QR",
  },
  {
    name: "Jorge Ramírez",
    schedule: "07:00 – 15:00",
    checkIn: "06:55",
    status: "Salida registrada",
    method: "GPS",
  },
  {
    name: "Carla Torres",
    schedule: "08:00 – 17:00",
    checkIn: null,
    status: "Sin registro",
    method: "—",
  },
];

export const demoKpis = [
  { label: "Personal activo", value: 24 },
  { label: "Presentes", value: 19 },
  { label: "Retardos", value: 3 },
  { label: "Incidencias abiertas", value: 2 },
] as const;

export const demoWeek = [
  { day: "L", value: 22 },
  { day: "M", value: 23 },
  { day: "M", value: 21 },
  { day: "J", value: 24 },
  { day: "V", value: 19 },
  { day: "S", value: 8 },
  { day: "D", value: 0 },
] as const;

export const demoHistory = [
  {
    date: "Miércoles 27 nov",
    events: [
      { type: "Entrada", time: "07:56", method: "GPS + QR" },
      { type: "Inicio de descanso", time: "13:00", method: "GPS + QR" },
      { type: "Fin de descanso", time: "13:45", method: "GPS + QR" },
    ],
  },
  {
    date: "Martes 26 nov",
    events: [
      { type: "Entrada", time: "07:58", method: "GPS + QR" },
      { type: "Salida", time: "17:03", method: "GPS + QR" },
    ],
  },
] as const;

export const demoStaff = [
  {
    code: "A-001",
    name: "Ana Martínez",
    branch: "Matriz León",
    role: "Colaborador",
    status: "Activo",
  },
  {
    code: "A-002",
    name: "Luis Hernández",
    branch: "Matriz León",
    role: "Supervisor",
    status: "Activo",
  },
  {
    code: "A-003",
    name: "María López",
    branch: "Sucursal Silao",
    role: "Colaborador",
    status: "Invitado",
  },
  {
    code: "A-004",
    name: "Pedro Gómez",
    branch: "Sucursal Silao",
    role: "Colaborador",
    status: "Baja",
  },
] as const;

export const demoSchedules = [
  {
    name: "Administrativo",
    hours: "08:00 – 17:00",
    days: "Lun a Vie",
    tolerance: "10 min",
    night: false,
  },
  {
    name: "Turno nocturno",
    hours: "22:00 – 06:00",
    days: "Lun a Sáb",
    tolerance: "5 min",
    night: true,
  },
] as const;

export const demoIncidents = [
  {
    date: "27 nov",
    name: "Luis Hernández",
    type: "Retardo",
    detail: "Entrada 08:14; horario 08:00 con tolerancia de 10 min",
    status: "Abierta",
  },
  {
    date: "26 nov",
    name: "Carla Torres",
    type: "Sin salida registrada",
    detail: "Jornada abierta más de 16 h",
    status: "Abierta",
  },
  {
    date: "25 nov",
    name: "Jorge Ramírez",
    type: "Corrección manual",
    detail: "Salida agregada por supervisor",
    status: "Resuelta",
  },
] as const;
