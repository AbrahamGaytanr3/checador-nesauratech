"use client";

import { Download, FileUp, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Alert, Badge, Button, ButtonLink, Card, Label, Table, Td, Th, type Tone } from "@/components/ui";
import { IMPORT_TEMPLATE, MAX_IMPORT_ROWS, parseImportText, type ImportRow } from "@/lib/jornada/csv";
import {
  importEmployeesAction,
  type ImportRowStatus,
  type ImportSummary,
} from "@/lib/jornada/import-actions";

const STATUS: Record<ImportRowStatus, { label: string; tone: Tone }> = {
  valido: { label: "Listo para cargar", tone: "success" },
  creado: { label: "Creado", tone: "success" },
  omitido: { label: "Omitido", tone: "warning" },
  error: { label: "Con error", tone: "danger" },
};

const textareaClass =
  "border-line bg-surface text-ink block min-h-40 w-full rounded-xl border px-3 py-2 font-mono text-sm placeholder:text-slate-400";

function downloadTemplate() {
  // El BOM hace que Excel abra los acentos bien.
  const blob = new Blob(["\uFEFF", IMPORT_TEMPLATE], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "plantilla-colaboradores.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportEmployees() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [sourceName, setSourceName] = useState<string | undefined>();
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setText("");
    setSourceName(undefined);
    setRows(null);
    setSummary(null);
    setNotice(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) {
      setError("El archivo es demasiado grande (máximo 2 MB).");
      return;
    }
    setSourceName(file.name);
    setText(await file.text());
    setRows(null);
    setSummary(null);
    setError(null);
  }

  function review() {
    setError(null);
    setNotice(null);
    setSummary(null);
    const parsed = parseImportText(text);
    if (!parsed.ok) {
      setRows(null);
      setError(parsed.error);
      return;
    }
    setRows(parsed.rows);
    if (parsed.ignoredColumns.length > 0) {
      setNotice(`Se ignoraron columnas que no se usan: ${parsed.ignoredColumns.join(", ")}.`);
    }
    startTransition(async () => {
      const res = await importEmployeesAction({ rows: parsed.rows, dryRun: true, sourceName });
      if (!res.ok) setError(res.message);
      else setSummary(res.summary);
    });
  }

  function load() {
    if (!rows) return;
    setError(null);
    startTransition(async () => {
      const res = await importEmployeesAction({ rows, dryRun: false, sourceName });
      if (!res.ok) setError(res.message);
      else setSummary(res.summary);
    });
  }

  const loaded = summary !== null && !summary.dryRun;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-ink text-sm">
              Sube un archivo <strong>CSV</strong> (desde Excel: Guardar como → CSV) o pega la lista aquí. La primera fila debe tener los
              encabezados. Obligatorios: <strong>codigo</strong> y <strong>nombre</strong>. Opcionales: correo, sucursal, puesto, curp,
              modalidad (presencial, híbrido o remoto) y días remotos.
            </p>
            <p className="text-ink-muted mt-1 text-sm">
              Los colaboradores se crean <strong>sin cuenta de acceso</strong>; después puedes invitarlos desde su ficha. Máximo {MAX_IMPORT_ROWS}{" "}
              por carga.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" icon={<Download aria-hidden="true" className="size-4" />} onClick={downloadTemplate}>
              Descargar plantilla
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<FileUp aria-hidden="true" className="size-4" />}
              onClick={() => fileRef.current?.click()}
              disabled={loaded}
            >
              Elegir archivo CSV
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              aria-label="Archivo CSV de colaboradores"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            {sourceName && <span className="text-ink-muted self-center text-sm">{sourceName}</span>}
          </div>
          <div>
            <Label htmlFor="import-text">O pega la lista</Label>
            <textarea
              id="import-text"
              className={textareaClass}
              value={text}
              disabled={loaded}
              placeholder={"codigo,nombre,correo,sucursal,puesto,curp,modalidad,dias remotos\nE001,Ana López,ana@empresa.com,Matriz,Recepcionista,,presencial,"}
              onChange={(e) => {
                setText(e.target.value);
                setSourceName(undefined);
                setRows(null);
                setSummary(null);
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={review} loading={pending && !loaded} disabled={text.trim() === "" || loaded} icon={<Upload aria-hidden="true" className="size-4" />}>
              Revisar lista
            </Button>
            {(text !== "" || summary) && (
              <Button type="button" variant="ghost" onClick={reset} disabled={pending}>
                {loaded ? "Importar otra lista" : "Limpiar"}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="info">{notice}</Alert>}

      {summary && (
        <section aria-labelledby="import-result" className="flex flex-col gap-4">
          <h2 id="import-result" className="text-ink text-lg font-semibold">
            {loaded ? "Resultado de la carga" : "Revisión de la lista (aún no se guardó nada)"}
          </h2>
          <div className="flex flex-wrap gap-2">
            {loaded ? (
              <Badge tone="success">{summary.creados} creados</Badge>
            ) : (
              <Badge tone="success">{summary.validos} listos para cargar</Badge>
            )}
            <Badge tone="warning">{summary.omitidos} omitidos</Badge>
            <Badge tone="danger">{summary.errores} con error</Badge>
            <Badge tone="neutral">{summary.total} filas</Badge>
          </div>

          <Table caption="Resultado fila por fila">
            <thead>
              <tr>
                <Th>Fila</Th>
                <Th>Código</Th>
                <Th>Nombre</Th>
                <Th>Estado</Th>
                <Th>Detalle</Th>
              </tr>
            </thead>
            <tbody>
              {summary.filas.map((f) => (
                <tr key={f.fila}>
                  <Td className="tabular-nums">{f.fila}</Td>
                  <Td>{f.codigo || "—"}</Td>
                  <Td>{f.nombre || "—"}</Td>
                  <Td>
                    <Badge tone={STATUS[f.estado].tone}>{STATUS[f.estado].label}</Badge>
                  </Td>
                  <Td className="text-ink-muted text-xs">{f.mensajes.join(" ") || "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>

          {!loaded && (
            <div className="flex flex-col gap-2">
              {summary.errores > 0 && (
                <Alert tone="warning">
                  Las filas con error no se cargarán. Corrige tu archivo y vuelve a revisarlo, o carga solo las filas listas.
                </Alert>
              )}
              <div>
                <Button type="button" onClick={load} loading={pending} disabled={summary.validos === 0}>
                  Cargar {summary.validos} {summary.validos === 1 ? "colaborador" : "colaboradores"}
                </Button>
              </div>
            </div>
          )}
          {loaded && (
            <div className="flex flex-col gap-2">
              <Alert tone={summary.creados > 0 ? "success" : "warning"}>
                {summary.creados > 0
                  ? `Se crearon ${summary.creados} colaboradores. Ya aparecen en Personal.`
                  : "No se creó ningún colaborador."}
              </Alert>
              <div>
                <ButtonLink href="/personal">Ir a Personal</ButtonLink>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
