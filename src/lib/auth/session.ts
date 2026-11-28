import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadSessionContext, type SessionContext } from "./context";

/**
 * Contexto de la sesión actual, memorizado por petición (React `cache`).
 * Lee cookies: llámalo solo dentro de un límite <Suspense> o en Server Functions.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSupabaseServerClient();
  return loadSessionContext(supabase);
});
