import { expect, test, type Page } from "@playwright/test";

const BRANCH = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

test.describe("servicios de QR sin sesión", () => {
  test("emitir y revocar responden 401", async ({ request }) => {
    const issue = await request.post("/api/qr/issue", { data: { branchId: BRANCH } });
    expect(issue.status()).toBe(401);
    const revoke = await request.post("/api/qr/revoke", { data: { qrId: BRANCH } });
    expect(revoke.status()).toBe(401);
  });
  test("cuerpo inválido → 400 y otro origen → 403", async ({ request }) => {
    expect((await request.post("/api/qr/issue", { data: { branchId: "x" } })).status()).toBe(400);
    const cross = await request.post("/api/qr/issue", {
      headers: { origin: "https://sitio-malicioso.example" },
      data: { branchId: BRANCH },
    });
    expect(cross.status()).toBe(403);
  });
});

/**
 * Flujo real: el admin abre /qr, se toma el token de la respuesta de /api/qr/issue y el
 * colaborador lo envía a /api/attendance. Se OMITE sin:
 *   E2E_ADMIN_EMAIL/PASSWORD, E2E_COLLABORATOR_EMAIL/PASSWORD y E2E_QR_FLOW=1
 * Requisito: la PRIMERA sucursal activa del admin es la del colaborador y usa método QR.
 * La lectura con cámara real se verifica a mano (ver docs/reportes/etapa-07.md).
 */
const env = process.env;
const ready =
  env.E2E_QR_FLOW === "1" &&
  !!env.E2E_ADMIN_EMAIL &&
  !!env.E2E_ADMIN_PASSWORD &&
  !!env.E2E_COLLABORATOR_EMAIL &&
  !!env.E2E_COLLABORATOR_PASSWORD;

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test.describe("QR dinámico con sesión real", () => {
  test.skip(!ready, "Define E2E_ADMIN_*, E2E_COLLABORATOR_* y E2E_QR_FLOW=1");

  test("el colaborador registra con el token que muestra /qr", async ({ browser }, info) => {
    test.skip(info.project.name !== "escritorio-chromium", "Solo en escritorio");
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await login(admin, env.E2E_ADMIN_EMAIL!, env.E2E_ADMIN_PASSWORD!);
    await expect(admin).toHaveURL(/\/panel$/);
    const issued = admin.waitForResponse((r) => r.url().endsWith("/api/qr/issue") && r.status() === 200);
    await admin.goto("/qr");
    const { token } = await (await issued).json();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    await expect(admin.getByRole("img", { name: /código qr de asistencia/i })).toBeVisible();

    const colCtx = await browser.newContext();
    const col = await colCtx.newPage();
    await login(col, env.E2E_COLLABORATOR_EMAIL!, env.E2E_COLLABORATOR_PASSWORD!);
    await expect(col).toHaveURL(/\/inicio$/);
    const state = await col.evaluate(async () => {
      const s = document.body.innerText;
      return s.includes("Registrar entrada") ? "check_in" : "check_out";
    });
    const res = await col.request.post("/api/attendance", {
      data: { eventType: state, idempotencyKey: crypto.randomUUID(), qrToken: token },
    });
    expect(await res.json()).toMatchObject({ ok: true });

    // Revocado: el mismo token ya no sirve.
    await admin.getByRole("button", { name: "Revocar código actual" }).click();
    await expect(admin.getByText(/código anterior revocado/i)).toBeVisible();
    const again = await col.request.post("/api/attendance", {
      data: { eventType: state === "check_in" ? "check_out" : "check_in", idempotencyKey: crypto.randomUUID(), qrToken: token },
    });
    expect(await again.json()).toMatchObject({ ok: false, code: "qr_revoked" });
    await adminCtx.close();
    await colCtx.close();
  });
});
