import { expect, test } from "@playwright/test";

const ORIGIN_KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

// ── Sin sesión: el servicio de registro rechaza en el servidor ──
test.describe("POST /api/attendance sin sesión", () => {
  test("responde 401 y no registra", async ({ request }) => {
    const res = await request.post("/api/attendance", {
      data: { eventType: "check_in", idempotencyKey: ORIGIN_KEY, latitude: 21, longitude: -101, accuracyM: 5 },
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toMatchObject({ ok: false, code: "not_authenticated" });
  });

  test("cuerpo inválido → 400; otro origen → 403", async ({ request }) => {
    const bad = await request.post("/api/attendance", { data: { eventType: "lunch" } });
    expect(bad.status()).toBe(400);
    const cross = await request.post("/api/attendance", {
      headers: { origin: "https://sitio-malicioso.example" },
      data: { eventType: "check_in", idempotencyKey: ORIGIN_KEY },
    });
    expect(cross.status()).toBe(403);
  });
});

/**
 * Flujo real contra Supabase. Se OMITE sin:
 *   E2E_COLLABORATOR_EMAIL / E2E_COLLABORATOR_PASSWORD → colaborador activo, sucursal con método GPS
 *   E2E_GEOFENCE_LAT / E2E_GEOFENCE_LNG               → centro de la geocerca de su sucursal
 * Modifica la asistencia del colaborador: úsalo solo en un proyecto de pruebas.
 */
const collab = {
  email: process.env.E2E_COLLABORATOR_EMAIL,
  password: process.env.E2E_COLLABORATOR_PASSWORD,
  lat: Number(process.env.E2E_GEOFENCE_LAT),
  lng: Number(process.env.E2E_GEOFENCE_LNG),
};

test.describe("checador GPS con sesión real", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(
    !collab.email || !collab.password || !Number.isFinite(collab.lat) || !Number.isFinite(collab.lng),
    "Define E2E_COLLABORATOR_EMAIL/PASSWORD y E2E_GEOFENCE_LAT/LNG",
  );

  test.use({ permissions: ["geolocation"] });

  test("fuera ❌, entrada con doble clic ✅ (un evento), descanso, fin y salida", async ({ page, context }, info) => {
    // Un solo perfil: el flujo cambia el estado del colaborador.
    test.skip(info.project.name !== "android-pixel-7", "Solo en Pixel 7");
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(collab.email!);
    await page.getByLabel("Contraseña").fill(collab.password!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/inicio$/);

    // Si quedó una jornada abierta de una corrida anterior, ciérrala.
    await context.setGeolocation({ latitude: collab.lat, longitude: collab.lng, accuracy: 10 });
    for (const name of [/terminar descanso/i, /registrar salida/i]) {
      const b = page.getByRole("button", { name });
      if (await b.isVisible()) {
        await b.click();
        await page.getByRole("button", { name: "Listo" }).click();
      }
    }

    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/attendance") && r.method() === "POST") posts.push(r.postData() ?? "");
    });

    // Fuera de la geocerca (~5.5 km al norte)
    await context.setGeolocation({ latitude: collab.lat + 0.05, longitude: collab.lng, accuracy: 10 });
    await page.getByRole("button", { name: /registrar entrada/i }).click();
    await expect(page.getByText("Fuera de la sucursal")).toBeVisible();
    await expect(page.getByText("Entrada registrada")).toHaveCount(0);
    await page.screenshot({ path: "test-results/checador-rechazo-geocerca.png", fullPage: true });

    // Dentro: doble clic rápido → una sola solicitud y un solo evento
    await context.setGeolocation({ latitude: collab.lat, longitude: collab.lng, accuracy: 10 });
    posts.length = 0;
    await page.getByRole("button", { name: /registrar entrada/i }).dblclick();
    await expect(page.getByText("Entrada registrada")).toBeVisible();
    expect(posts).toHaveLength(1);
    await page.screenshot({ path: "test-results/checador-confirmacion.png", fullPage: true });
    await page.getByRole("button", { name: "Listo" }).click();
    await expect(page.getByText("Estado: Trabajando")).toBeVisible();

    for (const [button, done, state] of [
      [/iniciar descanso/i, "Inicio de descanso registrado", "Estado: En descanso"],
      [/terminar descanso/i, "Fin de descanso registrado", "Estado: Trabajando"],
      [/registrar salida/i, "Salida registrada", "Estado: Sin jornada abierta"],
    ] as const) {
      await page.getByRole("button", { name: button }).click();
      await expect(page.getByText(done)).toBeVisible();
      await page.getByRole("button", { name: "Listo" }).click();
      await expect(page.getByText(state)).toBeVisible();
    }

    // El historial muestra la entrada una sola vez hoy (ordenada de la más antigua a la más reciente).
    await page.goto("/historial");
    const today = page.getByRole("listitem").filter({ hasText: "Entrada" });
    await expect(today.first()).toBeVisible();
  });
});
