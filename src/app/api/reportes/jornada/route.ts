import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { exportDocSchema, exportToCsv, flattenExport, preambleLines } from "@/lib/jornada/export";
import { jornadaErrorMessage } from "@/lib/jornada/errors";
import { buildJornadaPdf } from "@/lib/jornada/pdf";
import { resolveRange } from "@/lib/reports/filters";
import { todayKey } from "@/lib/ops/time";
import { buildWorkbook } from "@/lib/reports/workbook";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (status: number, code: string, message: string, details?: string[]) =>
  NextResponse.json({ ok: false, code, message, details }, { status, headers: { "Cache-Control": "no-store" } });

/** `details` trae un arreglo JSON de avisos; cualquier otra cosa se omite (no se filtran errores internos). */
function parseDetails(details: string | null | undefined): string[] | undefined {
  try {
    const parsed = z.array(z.string()).safeParse(JSON.parse(details ?? ""));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const paramsSchema = z
  .object({
    formato: z.enum(["json", "csv", "xlsx", "pdf"]),
    periodo: optional(z.enum(["hoy", "semana", "quincena", "mes", "rango"])),
    desde: optional(dateKey),
    hasta: optional(dateKey),
    sucursal: optional(z.uuid()),
    colaborador: optional(z.uuid()),
    estricto: optional(z.enum(["1"])),
  })
  .strict();

const MIME = {
  json: "application/json; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

/**
 * GET /api/reportes/jornada?formato=json|csv|xlsx|pdf&periodo=&desde=&hasta=&sucursal=&colaborador=&estricto=1
 * Registro electrónico de la jornada. Los cuatro formatos salen del MISMO documento de fn_jornada_export
 * (hecho en el servidor, con el cliente de SESIÓN: RLS limita el alcance). Cada descarga queda en
 * la bitácora (fn_log_export) con el hash de integridad; si no se puede registrar, no se entrega el archivo.
 * estricto=1: para entregar a la autoridad; el servidor rechaza si faltan CURP, puesto, razón social, etc.
 */
export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return fail(401, "not_authenticated", "Inicia sesión para exportar.");
  if (ctx.profileStatus !== "active" || !ctx.company || ctx.company.status !== "active" || !ctx.canManage) {
    return fail(403, "forbidden", "No tienes permiso para exportar.");
  }

  const parsed = paramsSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return fail(400, "invalid_request", "Parámetros de exportación inválidos.");
  const p = parsed.data;

  const resolved = resolveRange({ periodo: p.periodo, desde: p.desde, hasta: p.hasta }, todayKey(ctx.company.timezone));
  if (resolved.error !== undefined) return fail(400, "invalid_range", resolved.error);
  const { from, to } = resolved.range;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("fn_jornada_export", {
      p_from: from,
      p_to: to,
      p_branch_id: p.sucursal,
      p_employee_id: p.colaborador,
      p_strict: p.estricto === "1",
    });
    if (error) {
      return fail(
        error.message === "incomplete_identification_data" ? 422 : 400,
        error.message,
        jornadaErrorMessage({ code: error.message, message: error.message, hint: error.hint }),
        // La función lista lo que falta (una advertencia por línea) en `details`.
        parseDetails(error.details),
      );
    }
    const doc = exportDocSchema.safeParse(data);
    if (!doc.success) {
      console.error("[reportes/jornada] respuesta con formato inesperado");
      return fail(502, "unexpected_response", "El servidor devolvió un documento con formato inesperado.");
    }

    // Bitácora primero: un archivo oficial sin rastro de quién lo bajó no se entrega.
    const { error: logError } = await supabase.rpc("fn_log_export", {
      p_format: p.formato,
      p_from: from,
      p_to: to,
      p_branch_id: p.sucursal,
      p_employee_id: p.colaborador,
      p_hash: doc.data.integridad.hash,
    });
    if (logError) {
      console.error("[reportes/jornada] bitácora", logError.message);
      return fail(500, "log_failed", "No se pudo registrar la descarga en la bitácora. Intenta de nuevo.");
    }

    const base = `registro-jornada_${from}_${to}`;
    const headers = (ext: string) => ({
      "Content-Type": MIME[p.formato],
      "Content-Disposition": `attachment; filename="${base}.${ext}"`,
      "Cache-Control": "no-store",
      "X-Integrity-Sha256": doc.data.integridad.hash,
    });

    switch (p.formato) {
      case "json":
        // El JSON original, tal como lo emitió la base (es lo que respalda el hash).
        return new NextResponse(JSON.stringify(data, null, 2), { headers: headers("json") });
      case "csv":
        return new NextResponse(exportToCsv(doc.data), { headers: headers("csv") });
      case "pdf":
        return new NextResponse(buildJornadaPdf(doc.data) as BodyInit, { headers: headers("pdf") });
      case "xlsx": {
        const lines = preambleLines(doc.data);
        const buffer = await buildWorkbook([flattenExport(doc.data)], {
          company: doc.data.empleador.razon_social ?? doc.data.empleador.nombre_comercial ?? "Empresa",
          filtersLine: lines.slice(1).join(" · "),
          generatedAt: doc.data.generado_en,
          truncated: false,
        });
        return new NextResponse(new Uint8Array(buffer), { headers: headers("xlsx") });
      }
    }
  } catch (e) {
    console.error("[reportes/jornada]", e instanceof Error ? e.message : "error desconocido");
    return fail(500, "export_failed", "No se pudo generar el registro. Intenta de nuevo.");
  }
}

