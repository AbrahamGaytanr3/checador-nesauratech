import { Card, CardDescription, CardTitle } from "@/components/ui";
import { WEEKDAY_LABELS, WORK_MODE_LABELS, WORK_MODES } from "@/lib/validation/team";

/** Ficha completa para el supervisor: solo lectura (sin campos ni acciones). Los permisos los aplica la base. */
export function EmployeeReadOnlyCard(e: {
  employeeCode: string;
  fullName: string;
  email: string | null;
  branchName: string;
  role: string | null;
  active: boolean;
  account: string;
  curp: string;
  jobTitle: string | null;
  workMode: string;
  remoteDays: number[];
}) {
  const mode = WORK_MODES.find((m) => m === e.workMode);
  const days = e.remoteDays.map((d) => WEEKDAY_LABELS[d - 1]).filter(Boolean).join(", ");
  const rows: Array<[string, string]> = [
    ["Número de empleado", e.employeeCode],
    ["Nombre completo", e.fullName],
    ["CURP", e.curp || "Sin capturar"],
    ["Puesto", e.jobTitle || "Sin capturar"],
    ["Correo", e.email || "Sin capturar"],
    ["Sucursal", e.branchName],
    ["Modalidad", mode ? WORK_MODE_LABELS[mode] : e.workMode],
    ...(mode === "hybrid" ? ([["Días de teletrabajo", days || "Sin capturar"]] as Array<[string, string]>) : []),
    ["Estado", e.active ? "Activo" : "Dado de baja"],
    ["Cuenta", e.account],
    ["Rol", e.role ?? "—"],
  ];
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <CardTitle>Datos del colaborador</CardTitle>
        <CardDescription>Solo lectura. Para corregir un dato, pídeselo a un administrador.</CardDescription>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="font-medium break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
