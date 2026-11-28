import { expect, test } from "@playwright/test";

test("el manifiesto es válido para instalar la app", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBeTruthy();
  const m = await res.json();
  expect(m.display).toBe("standalone");
  expect(m.short_name).toBe("Checador");
  expect(m.start_url).toBe("/inicio");
  expect(m.theme_color).toBe("#1565C0");
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  for (const icon of m.icons as Array<{ src: string }>) {
    const img = await request.get(icon.src);
    expect(img.status(), icon.src).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
  }
});

test("el service worker se sirve sin caché", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test.describe("solo Chromium", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Usa el protocolo de Chrome");

  test("Chrome no reporta errores de instalación (PWA instalable)", async ({ page }) => {
    await page.goto("/login");
    await page.evaluate(() => navigator.serviceWorker.ready);
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    // Playwright siempre usa contextos de incógnito, donde Chrome nunca permite instalar.
    // Ese único motivo es del entorno de prueba, no de la app; cualquier otro error sí falla.
    const errores = installabilityErrors
      .map((e) => e.errorId)
      .filter((id) => id !== "in-incognito");
    expect(errores).toEqual([]);
  });

  test("sin conexión, una navegación muestra la página /offline", async ({ page, context }) => {
    await page.goto("/login");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // la página queda controlada por el service worker
    await context.setOffline(true);
    await page.goto("/historial").catch(() => undefined);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sin conexión");
    await context.setOffline(false);
  });

  test("el service worker no guarda respuestas de /api ni páginas con datos", async ({ page }) => {
    await page.goto("/login");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.goto("/registro");
    const cached = await page.evaluate(async () => {
      const keys: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) keys.push(new URL(req.url).pathname);
      }
      return keys;
    });
    expect(cached).toContain("/offline");
    expect(cached.some((p) => p.startsWith("/api/"))).toBe(false);
    expect(cached).not.toContain("/registro");
    expect(cached).not.toContain("/inicio");
  });
});
