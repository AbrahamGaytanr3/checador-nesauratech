export type HealthResult = {
  status: "ok" | "degraded";
  checks: { app: "ok"; database: "ok" | "error" };
  time: string;
};

export type HealthDeps = {
  /** Consulta mínima a la base. Debe lanzar o devolver `error` si no responde. */
  pingDatabase: () => Promise<{ error: unknown } | void>;
  now?: () => Date;
  timeoutMs?: number;
  log?: (msg: string, extra?: unknown) => void;
};

/**
 * Estado del servicio para monitores externos. Solo devuelve "ok"/"error":
 * nunca datos de la empresa, versiones, llaves ni mensajes internos.
 */
export async function checkHealth(deps: HealthDeps): Promise<{ httpStatus: 200 | 503; body: HealthResult }> {
  const log = deps.log ?? ((msg, extra) => console.error(`[health] ${msg}`, extra ?? ""));
  const timeoutMs = deps.timeoutMs ?? 5000;
  let database: "ok" | "error" = "ok";
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    });
    const res = await Promise.race([deps.pingDatabase(), timeout]);
    if (res && res.error) {
      database = "error";
      log("la base respondió con error", res.error);
    }
  } catch (e) {
    database = "error";
    log("la base no respondió", e instanceof Error ? e.message : e);
  } finally {
    if (timer) clearTimeout(timer);
  }

  const ok = database === "ok";
  return {
    httpStatus: ok ? 200 : 503,
    body: {
      status: ok ? "ok" : "degraded",
      checks: { app: "ok", database },
      time: (deps.now?.() ?? new Date()).toISOString(),
    },
  };
}
