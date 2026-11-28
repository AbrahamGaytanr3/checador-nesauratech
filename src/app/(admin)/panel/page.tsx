import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusTone } from "@/components/layout/statusTone";
import { Badge, Button, Card, CardTitle, Table, Td, Th } from "@/components/ui";
import { demoKpis, demoToday, demoWeek } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Panel de control" };

function WeekChart() {
  const max = Math.max(...demoWeek.map((d) => d.value), 1);
  return (
    <figure>
      <svg
        viewBox="0 0 280 120"
        role="img"
        aria-labelledby="grafica-semana"
        className="h-40 w-full"
      >
        <title id="grafica-semana">
          {`Asistencias por día de la semana: ${demoWeek.map((d) => `${d.day} ${d.value}`).join(", ")}`}
        </title>
        {demoWeek.map((d, i) => {
          const h = (d.value / max) * 90;
          return (
            <g key={i}>
              <rect
                x={10 + i * 38}
                y={100 - h}
                width={24}
                height={h}
                rx={4}
                className={d.value === max ? "fill-primary" : "fill-primary/40"}
              />
              <text
                x={22 + i * 38}
                y={115}
                textAnchor="middle"
                className="fill-ink-muted text-[10px]"
              >
                {d.day}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export default function PanelPage() {
  return (
    <>
      <PageHeader
        title="Panel de control"
        description="Asistencia del día en tiempo real."
        demo
        actions={
          <Button variant="outline" disabled title="Etapa 6A">
            Actualizar
          </Button>
        }
      />
      <ul className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {demoKpis.map((k) => (
          <li key={k.label}>
            <Card className="p-4">
              <p className="text-ink-muted text-sm">{k.label}</p>
              <p className="text-primary-dark mt-1 text-3xl font-bold tabular-nums">{k.value}</p>
            </Card>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Table caption="Asistencia del día">
            <thead>
              <tr>
                <Th>Colaborador</Th>
                <Th>Horario</Th>
                <Th>Entrada</Th>
                <Th>Estado</Th>
                <Th>Método</Th>
                <Th>Acción</Th>
              </tr>
            </thead>
            <tbody>
              {demoToday.map((r) => (
                <tr key={r.name}>
                  <Td className="font-medium">{r.name}</Td>
                  <Td className="whitespace-nowrap tabular-nums">{r.schedule}</Td>
                  <Td className="tabular-nums">{r.checkIn ?? "—"}</Td>
                  <Td>
                    <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  </Td>
                  <Td className="whitespace-nowrap">{r.method}</Td>
                  <Td>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled
                      title="Etapa 6"
                      className="whitespace-nowrap"
                    >
                      Ver detalle
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        <Card>
          <CardTitle>Asistencias de la semana</CardTitle>
          <WeekChart />
        </Card>
      </div>
    </>
  );
}
