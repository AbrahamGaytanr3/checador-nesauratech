import { expect, test, type Page } from "@playwright/test";

/**
 * Flujo real de la etapa 6A: el admin anula un registro y agrega uno manual desde la
 * ficha del colaborador; el colaborador lo ve en su historial y queda en auditoría.
 * Se OMITE sin: E2E_ADMIN_EMAIL/PASSWORD, E2E_COLLABORATOR_EMAIL/PASSWORD,
 * E2E_COLLABORATOR_EMPLOYEE_ID y E2E_CORRECTIONS_FLOW=1 (escribe datos reales:
 * usar solo en un proyecto de pruebas).
 */
const env = process.env;
const ready =
  env.E2E_CORRECTIONS_FLOW === "1" &&
  !!env.E2E_ADMIN_EMAIL &&
  !!env.E2E_ADMIN_PASSWORD &&
  !!env.E2E_COLLABORATOR_EMAIL &&
  !!env.E2E_COLLABORATOR_PASSWORD &&
  !!env.E2E_COLLABORATOR_EMPLOYEE_ID;

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test.describe("correcciones con sesión real", () => {
  test.skip(!ready, "Define E2E_ADMIN_*, E2E_COLLABORATOR_*, E2E_COLLABORATOR_EMPLOYEE_ID y E2E_CORRECTIONS_FLOW=1");

  test("anular, agregar manual, verlo en historial y en auditoría", async ({ browser }, info) => {
    test.skip(info.project.name !== "escritorio-chromium", "Solo en escritorio");
    const stamp = Date.now().toString(36);
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await login(admin, env.E2E_ADMIN_EMAIL!, env.E2E_ADMIN_PASSWORD!);
    await expect(admin).toHaveURL(/\/panel$/);
    await admin.goto(`/personal/${env.E2E_COLLABORATOR_EMPLOYEE_ID}`);

    // 1) Registro manual: el motivo corto se rechaza; uno válido se guarda.
    await admin.getByRole("button", { name: "Agregar registro manual" }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByLabel("Movimiento").selectOption("check_in");
    // Se usa la fecha y hora precargadas (hora local de la sucursal, nunca futura).
    await dialog.getByLabel("Motivo").fill("corto");
    await dialog.getByRole("button", { name: "Agregar registro" }).click();
    await expect(dialog.getByText(/al menos 10 caracteres/i)).toBeVisible();
    await dialog.getByLabel("Motivo").fill(`Prueba E2E ${stamp} olvidó checar`);
    await dialog.getByRole("button", { name: "Agregar registro" }).click();
    await expect(dialog.getByText(/registro manual agregado/i)).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar" }).click();

    // 2) Anular el registro más reciente.
    await admin.getByRole("button", { name: "Anular" }).first().click();
    const voidDialog = admin.getByRole("dialog");
    await voidDialog.getByLabel("Motivo").fill(`Anulación E2E ${stamp} duplicado`);
    await voidDialog.getByRole("button", { name: "Anular registro" }).click();
    await expect(voidDialog.getByText(/registro anulado/i)).toBeVisible();
    await voidDialog.getByRole("button", { name: "Cerrar" }).click();
    await expect(admin.getByText(`Motivo: Anulación E2E ${stamp} duplicado`)).toBeVisible();

    // 3) Queda en auditoría.
    await admin.goto("/auditoria?entidad=attendance_events");
    await expect(admin.getByRole("table", { name: "Registro de auditoría" })).toBeVisible();
    await expect(admin.getByText("Registro manual").first()).toBeVisible();
    await expect(admin.getByText("Anulado").first()).toBeVisible();

    // 4) El colaborador lo ve en su historial.
    const colCtx = await browser.newContext();
    const col = await colCtx.newPage();
    await login(col, env.E2E_COLLABORATOR_EMAIL!, env.E2E_COLLABORATOR_PASSWORD!);
    await col.goto("/historial");
    await expect(col.getByText(new RegExp(`Anulación E2E ${stamp}`))).toBeVisible();
    await adminCtx.close();
    await colCtx.close();
  });
});
