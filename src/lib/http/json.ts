/** Utilidades compartidas de los route handlers: defensa de origen y lectura de JSON. */
import { NextResponse, type NextRequest } from "next/server";
type ApiResult = { status: number; body: unknown };

/** Rechaza peticiones de otro origen (defensa CSRF para rutas sin cuerpo JSON). */
export function rejectForeignOrigin(request: NextRequest): NextResponse | null {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ ok: false, code: "forbidden", message: "Origen no permitido." }, { status: 403 });
  }
  return null;
}

export async function readJson(request: NextRequest): Promise<{ body?: unknown; error?: NextResponse }> {
  const foreign = rejectForeignOrigin(request);
  if (foreign) return { error: foreign };
  try {
    return { body: await request.json() };
  } catch {
    return { error: NextResponse.json({ ok: false, code: "invalid_request", message: "Solicitud inválida." }, { status: 400 }) };
  }
}

export function respond({ status, body }: ApiResult) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
