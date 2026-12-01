import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

export type ServerSupabaseClient = SupabaseClient<Database>;

/**
 * Cliente de Supabase para Server Components, Server Functions y Route Handlers.
 * Actúa con la sesión del usuario (cookies), así que RLS sigue aplicando.
 * Crea uno nuevo por petición: nunca lo compartas entre usuarios.
 */
export async function createSupabaseServerClient(): Promise<ServerSupabaseClient> {
  const env = getPublicEnv();
  // La sesión de Supabase usa Date.now(): con cacheComponents hay que marcar la
  // petición como dinámica antes, o Next 16 lo reporta al prerenderizar la ruta.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Llamado desde un Server Component, donde no se pueden escribir cookies.
            // No hay problema: src/proxy.ts refresca la sesión en cada petición.
          }
        },
      },
    },
  );
}
