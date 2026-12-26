"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jornadaErrorMessage } from "./errors";

const cell = z.string().max(300);
const importInputSchema = z.object({
  rows: z
    .array(
      z.object({
        employee_code: cell,
        full_name: cell,
        email: cell,
        branch: cell,
        job_title: cell,
        curp: cell,
        work_mode: cell,
        remote_days: cell,
      }),
    )
    .min(1, { error: "No hay filas para importar." })
    .max(500, { error: "El máximo por carga es de 500 filas." }),
  dryRun: z.boolean(),
  sourceName: z.string().max(200).optional(),
});

export type ImportRowStatus = "valido" | "creado" | "omitido" | "error";
export type ImportRowResult = { fila: number; codigo: string; nombre: string; estado: ImportRowStatus; mensajes: string[] };
export type ImportSummary = {
  dryRun: boolean;
  total: number;
  validos: number;
  creados: number;
  omitidos: number;
  errores: number;
  filas: ImportRowResult[];
};
export type ImportResult = { ok: true; summary: ImportSummary } | { ok: false; message: string };

/** Forma esperada de la respuesta de fn_import_employees (se valida: nunca se confía a ciegas en el JSON). */
const responseSchema = z.object({
  dry_run: z.boolean(),
  total: z.number(),
  validos: z.number(),
  creados: z.number(),
  omitidos: z.number(),
  errores: z.number(),
  filas: z.array(
    z.object({
      fila: z.number(),
      codigo: z.string(),
      nombre: z.string(),
      estado: z.enum(["valido", "creado", "omitido", "error"]),
      mensajes: z.array(z.string()),
    }),
  ),
});

/**
 * Valida (dryRun = true, no guarda nada) o carga (dryRun = false) la lista de colaboradores.
 * Las reglas viven en fn_import_employees; aquí solo se revisa el permiso para dar un mensaje claro.
 */
export async function importEmployeesAction(input: unknown): Promise<ImportResult> {
  const parsed = importInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Los datos enviados no son válidos." };
  }
  const ctx = await getSessionContext();
  if (!ctx?.company || !ctx.isAdmin) {
    return { ok: false, message: "Solo el administrador puede importar colaboradores." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("fn_import_employees", {
    p_rows: parsed.data.rows,
    p_dry_run: parsed.data.dryRun,
    ...(parsed.data.sourceName ? { p_source_name: parsed.data.sourceName } : {}),
  });
  if (error) return { ok: false, message: jornadaErrorMessage(error) };

  const body = responseSchema.safeParse(data);
  if (!body.success) return { ok: false, message: "El servidor respondió con un formato inesperado." };

  if (!parsed.data.dryRun) refresh();
  return {
    ok: true,
    summary: {
      dryRun: body.data.dry_run,
      total: body.data.total,
      validos: body.data.validos,
      creados: body.data.creados,
      omitidos: body.data.omitidos,
      errores: body.data.errores,
      filas: body.data.filas,
    },
  };
}
