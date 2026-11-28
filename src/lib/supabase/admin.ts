import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { getServerEnv } from "@/lib/env.server";
import type { Database } from "./database.types";

export type AdminSupabaseClient = SupabaseClient<Database>;

/**
 * Cliente con la service role key: IGNORA RLS.
 * Úsalo solo en código de servidor y solo para tareas que lo necesitan
 * (por ejemplo, invitar usuarios). Nunca lo expongas a un componente cliente:
 * el import de "server-only" y la regla de ESLint lo impiden.
 */
export function createSupabaseAdminClient(): AdminSupabaseClient {
  const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();
  const { SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  return createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
