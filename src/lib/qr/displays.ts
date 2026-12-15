export type DisplayState = "pending" | "pending_expired" | "online" | "stale";

/** Una pantalla está «en línea» si pidió un QR en los últimos 3 minutos (se renueva cada ~45 s). */
export const ONLINE_WINDOW_MS = 3 * 60_000;

export function displayState(
  d: { paired_at: string | null; last_seen_at: string | null; pairing_expires_at: string | null },
  nowMs: number,
): DisplayState {
  if (d.paired_at) {
    const seen = d.last_seen_at ? Date.parse(d.last_seen_at) : 0;
    return nowMs - seen <= ONLINE_WINDOW_MS ? "online" : "stale";
  }
  const expires = d.pairing_expires_at ? Date.parse(d.pairing_expires_at) : 0;
  return expires > nowMs ? "pending" : "pending_expired";
}
