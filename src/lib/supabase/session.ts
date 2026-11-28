import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnvSchema, readPublicEnvSource } from "@/lib/env";
import type { Database } from "./database.types";

let warnedMissingEnv = false;

/**
 * Refresca la sesión de Supabase en cada petición y escribe las cookies
 * renovadas en la respuesta. No decide permisos: la autorización real
 * vive en RLS y en las funciones fn_* de la base de datos.
 *
 * Si las variables de Supabase aún no están configuradas (por ejemplo, la
 * versión de prueba en Vercel antes de conectar la base), deja pasar la
 * petición sin sesión en lugar de tumbar todo el sitio.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const parsed = publicEnvSchema.safeParse(readPublicEnvSource());
  if (!parsed.success) {
    if (!warnedMissingEnv) {
      warnedMissingEnv = true;
      console.warn(
        "[proxy] Supabase no está configurado (revisa .env.local o las variables de Vercel); se omite el refresco de sesión.",
      );
    }
    return response;
  }
  const env = parsed.data;

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // getClaims() valida el JWT y, si expiró, lo renueva (dispara setAll).
  // No pongas código entre crear el cliente y esta llamada.
  await supabase.auth.getClaims();

  return response;
}
