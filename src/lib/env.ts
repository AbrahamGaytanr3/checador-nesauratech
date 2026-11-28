import { z } from "zod";

/**
 * Variables públicas (se incrustan en el bundle del navegador).
 * Next.js solo reemplaza `process.env.NEXT_PUBLIC_*` cuando se referencian de forma literal,
 * por eso se leen una por una en `readPublicEnvSource`.
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: "Debe ser una URL válida de Supabase" }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20, "La anon key parece incompleta"),
  NEXT_PUBLIC_APP_URL: z.url({ message: "Debe ser una URL válida" }),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Checador Digital | NesAura Tech"),
  NEXT_PUBLIC_DEFAULT_TIMEZONE: z.string().min(1).default("America/Mexico_City"),
  NEXT_PUBLIC_QR_REFRESH_SECONDS: z.coerce.number().int().min(10).max(3600).default(45),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function readPublicEnvSource(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_DEFAULT_TIMEZONE: process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE,
    NEXT_PUBLIC_QR_REFRESH_SECONDS: process.env.NEXT_PUBLIC_QR_REFRESH_SECONDS,
  };
}

/** Valida un conjunto de variables y lanza un error legible en español si algo falta. */
export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
  const result = publicEnvSchema.safeParse(cleaned);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(
      `Configuración inválida. Revisa tu archivo .env.local (ver .env.example):\n${detail}`,
    );
  }
  return result.data;
}

let cached: PublicEnv | undefined;

/** Se valida de forma diferida: la app solo falla cuando realmente necesita estas variables. */
export function getPublicEnv(): PublicEnv {
  cached ??= parsePublicEnv(readPublicEnvSource());
  return cached;
}
