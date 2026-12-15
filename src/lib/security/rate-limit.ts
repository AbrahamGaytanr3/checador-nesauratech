/**
 * Límite de intentos en memoria (ventana fija) para login, registro y recuperación.
 *
 * Es una defensa BÁSICA: vive en la memoria de cada instancia del servidor, así que
 * en Vercel (varias instancias, arranques en frío) no es global. En producción se
 * suma a los límites de Supabase Auth (Authentication → Rate Limits) y, si hace
 * falta, al firewall de Vercel. Ver docs/reportes/etapa-04.md.
 */
export type RateLimitRule = { limit: number; windowMs: number };

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterMs: number };

const MAX_KEYS = 10_000;

export function createRateLimiter(rule: RateLimitRule, now: () => number = Date.now) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  function prune(t: number) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= t) hits.delete(key);
    }
    // Si aun así hay demasiadas llaves (ataque con muchas IP), descarta las más antiguas.
    while (hits.size >= MAX_KEYS) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return function check(key: string): RateLimitResult {
    const t = now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      if (hits.size >= MAX_KEYS) prune(t);
      entry = { count: 0, resetAt: t + rule.windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    const allowed = entry.count <= rule.limit;
    return {
      allowed,
      remaining: Math.max(0, rule.limit - entry.count),
      retryAfterMs: allowed ? 0 : entry.resetAt - t,
    };
  };
}

export const RATE_LIMITS = {
  login: { limit: 10, windowMs: 5 * 60_000 },
  signup: { limit: 5, windowMs: 60 * 60_000 },
  recover: { limit: 5, windowMs: 15 * 60_000 },
  /** Por usuario: una persona registra 4 movimientos al día; 6/min deja margen para reintentos. */
  attendance: { limit: 6, windowMs: 60_000 },
  /** Canje de códigos de vinculación (sin sesión): por IP. El código tiene 50 bits y vence en 15 min. */
  qrPair: { limit: 8, windowMs: 5 * 60_000 },
} satisfies Record<string, RateLimitRule>;

export function retryMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  return `Demasiados intentos. Espera ${minutes} ${minutes === 1 ? "minuto" : "minutos"} e intenta de nuevo.`;
}
