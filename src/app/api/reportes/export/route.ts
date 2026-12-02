import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { buildReport } from "@/lib/reports/build";
import { exportParamsSchema, REPORT_TYPES } from "@/lib/reports/filters";
import { toCsv } from "@/lib/reports/tables";
import { buildWorkbook } from "@/lib/reports/workbook";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ ok: false, code, message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/reportes/export?formato=xlsx|csv&reporte=&periodo=&desde=&hasta=&sucursal=&colaborador=&tipo=
 * Usa el cliente de SESIÓN: RLS limita lo exportado al alcance del usuario (supervisor = su sucursal).
 * xlsx = una hoja por reporte; csv = el reporte elegido.
 */
export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return fail(401, "not_authenticated", "Inicia sesión para exportar.");
  if (ctx.profileStatus !== "active" || !ctx.company || ctx.company.status !== "active") {
    return fail(403, "forbidden", "No tienes permiso para exportar.");
  }
  if (!ctx.canManage) return fail(403, "forbidden", "No tienes permiso para exportar.");

  const parsed = exportParamsSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return fail(400, "invalid_request", "Parámetros de exportación inválidos.");
  const { formato = "xlsx", reporte = "diario", ...filters } = parsed.data;

  try {
    const supabase = await createSupabaseServerClient();
    const built = await buildReport(
      supabase,
      { ...ctx, company: ctx.company },
      { ...filters, reporte },
      formato === "csv" ? [reporte] : [...REPORT_TYPES],
    );
    if (built.error !== undefined) return fail(400, "invalid_range", built.error);

    const meta = {
      company: ctx.company.name,
      filtersLine: built.filtersLine,
      generatedAt: built.generatedAt,
      truncated: built.truncated,
    };
    const base = `${built.range.from}_${built.range.to}`;

    if (formato === "csv") {
      const csv = toCsv(built.tables[reporte], [
        [`${meta.company} — ${built.tables[reporte].name}`],
        [`Filtros aplicados: ${meta.filtersLine}`],
        [`Generado: ${meta.generatedAt}`],
        ...(meta.truncated ? [["AVISO: el reporte superó el límite de filas y está incompleto."]] : []),
      ]);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="reporte-${reporte}-${base}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const buffer = await buildWorkbook(REPORT_TYPES.map((t) => built.tables[t]), meta);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="reporte-asistencia-${base}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[reportes/export]", error instanceof Error ? error.message : "error desconocido");
    return fail(500, "export_failed", "No se pudo generar el reporte. Intenta de nuevo.");
  }
}
