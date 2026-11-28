import "server-only";
import { z } from "zod";

/**
 * Variables secretas: SOLO código de servidor.
 * El import de "server-only" hace fallar el build si un componente cliente importa este archivo.
 */
export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20, "La service role key parece incompleta"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY || undefined,
  });
  if (!result.success) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY en .env.local (solo servidor). Ver .env.example.",
    );
  }
  return result.data;
}

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
