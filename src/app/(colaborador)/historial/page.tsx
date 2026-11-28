import type { Metadata } from "next";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Badge, Card, Field, Select } from "@/components/ui";
import { DEMO_NOTICE, demoHistory } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Mi historial" };

export default function HistorialPage() {
  return (
    <>
      <CollaboratorHeader title="Mi historial">
        <p className="mt-1 text-sm text-blue-100">Tus movimientos registrados.</p>
      </CollaboratorHeader>
      <div className="-mt-4 flex flex-col gap-4 px-4">
        <Card>
          <Field label="Periodo">
            {(p) => (
              <Select defaultValue="semana" {...p}>
                <option value="semana">Esta semana</option>
                <option value="mes">Este mes</option>
                <option value="rango">Rango personalizado</option>
              </Select>
            )}
          </Field>
        </Card>
        {demoHistory.map((day) => (
          <Card key={day.date}>
            <h2 className="mb-3 font-semibold">{day.date}</h2>
            <ol className="flex flex-col gap-2">
              {day.events.map((ev) => (
                <li key={ev.type + ev.time} className="flex items-center justify-between text-sm">
                  <span>{ev.type}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone="info">{ev.method}</Badge>
                    <time className="font-medium tabular-nums">{ev.time}</time>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        ))}
        <p className="text-ink-muted px-1 text-xs">{DEMO_NOTICE}</p>
      </div>
    </>
  );
}
