import { expect, test } from "@playwright/test";

/** Etapa 7: encabezados y entradas malformadas. Sin sesión: nada debe filtrar detalles internos. */

const PAGES = ["/login", "/inicio", "/reportes", "/manifest.webmanifest"];

for (const path of PAGES) {
  test(`encabezados de seguridad en ${path}`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    const h = res.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("geolocation=(self)");
    expect(h["permissions-policy"]).toContain("camera=(self)");
    expect(h["strict-transport-security"]).toContain("max-age=");
    // La CSP solo se aplica en producción (el servidor de pruebas es `next start`).
    const csp = h["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("https://*.supabase.co");
    expect(csp).not.toContain("'unsafe-eval'");
  });
}

const POST_ENDPOINTS = ["/api/attendance", "/api/qr/issue", "/api/qr/revoke", "/api/admin/invitations"];
const FORBIDDEN_LEAKS = /stack|supabase\.co|postgres|SQLSTATE|node_modules|at .+\(.+:\d+:\d+\)|service_role|\.ts:\d+/i;

for (const endpoint of POST_ENDPOINTS) {
  test.describe(endpoint, () => {
    test("JSON roto → 400 sin detalles internos", async ({ request }) => {
      const res = await request.post(endpoint, {
        headers: { "content-type": "application/json" },
        data: "{no es json",
      });
      expect(res.status()).toBe(400);
      const text = await res.text();
      expect(text).not.toMatch(FORBIDDEN_LEAKS);
      expect(JSON.parse(text).ok).toBe(false);
    });

    for (const [name, data] of [
      ["arreglo", "[1,2,3]"],
      ["nulo", "null"],
      ["tipos incorrectos", JSON.stringify({ eventType: 5, idempotencyKey: {}, branchId: [], qrId: 1, employeeId: false })],
      ["campos enormes", JSON.stringify({ eventType: "x".repeat(100_000), branchId: "y".repeat(100_000) })],
    ] as const) {
      test(`cuerpo ${name} → 400/401/403, nunca 5xx ni detalles`, async ({ request }) => {
        const res = await request.post(endpoint, { headers: { "content-type": "application/json" }, data });
        expect([400, 401, 403, 413]).toContain(res.status());
        expect(await res.text()).not.toMatch(FORBIDDEN_LEAKS);
      });
    }

    test("origen externo → 403", async ({ request }) => {
      const res = await request.post(endpoint, {
        headers: { "content-type": "application/json", origin: "https://malo.example" },
        data: "{}",
      });
      expect(res.status()).toBe(403);
    });
  });
}

test.describe("GET /api/reportes/export", () => {
  test("sin sesión → 401", async ({ request }) => {
    const res = await request.get("/api/reportes/export?formato=csv");
    expect(res.status()).toBe(401);
    expect(await res.text()).not.toMatch(FORBIDDEN_LEAKS);
  });
  test("parámetros inválidos sin sesión no filtran nada", async ({ request }) => {
    const res = await request.get("/api/reportes/export?formato=exe&periodo=ayer&sucursal=%27%3B--");
    expect([400, 401]).toContain(res.status());
    expect(await res.text()).not.toMatch(FORBIDDEN_LEAKS);
  });
});

test.describe("GET /api/ausencias/:id/comprobante", () => {
  test("sin sesión → 401 (el comprobante es dato de salud)", async ({ request }) => {
    const res = await request.get("/api/ausencias/00000000-0000-4000-8000-000000000000/comprobante");
    expect(res.status()).toBe(401);
    expect(res.headers()["content-type"]).not.toContain("application/pdf");
    expect(await res.text()).not.toMatch(FORBIDDEN_LEAKS);
  });
  test("id inválido sin sesión no filtra nada", async ({ request }) => {
    const res = await request.get("/api/ausencias/%27%3B--/comprobante");
    expect([401, 404]).toContain(res.status());
    expect(await res.text()).not.toMatch(FORBIDDEN_LEAKS);
  });
});
