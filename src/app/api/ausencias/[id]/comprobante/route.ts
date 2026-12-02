import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ ok: false, code, message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/ausencias/:id/comprobante
 * Comprobante médico (dato de salud): se entrega solo al propio colaborador y a la gestión con alcance.
 * Usa el cliente de SESIÓN: RLS (tabla y storage) decide; nunca la service role.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx) return fail(401, "not_authenticated", "Inicia sesión para ver el comprobante.");
  if (ctx.profileStatus !== "active" || !ctx.company || ctx.company.status !== "active") {
    return fail(403, "forbidden", "No tienes permiso para ver este comprobante.");
  }

  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return fail(404, "not_found", "No encontramos ese comprobante.");

  const supabase = await createSupabaseServerClient();
  const { data: absence } = await supabase.from("absences").select("document_path").eq("id", id.data).maybeSingle();
  if (!absence?.document_path) return fail(404, "not_found", "No encontramos ese comprobante.");

  const { data: file, error } = await supabase.storage.from("absence-documents").download(absence.document_path);
  if (error || !file) return fail(404, "not_found", "No encontramos ese comprobante.");

  return new NextResponse(await file.arrayBuffer(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="comprobante-${id.data}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
