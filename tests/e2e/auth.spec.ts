import { expect, test, type Page } from "@playwright/test";

/**
 * Flujos con sesión real contra Supabase. Se OMITEN si no hay cuentas de prueba:
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD   → administrador con empresa
 *   E2E_COLLABORATOR_EMAIL / E2E_COLLABORATOR_PASSWORD → colaborador activo de esa empresa (opcional)
 * Úsalas solo con un proyecto de pruebas, nunca con datos reales.
 */
const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const collab = {
  email: process.env.E2E_COLLABORATOR_EMAIL,
  password: process.env.E2E_COLLABORATOR_PASSWORD,
};

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test.describe("administrador con sesión", () => {
  test.skip(!admin.email || !admin.password, "Define E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD");

  test("credenciales incorrectas muestran un error genérico", async ({ page }) => {
    await login(page, admin.email!, "contraseña-incorrecta-123");
    await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  });

  test("entra al panel, navega y cierra sesión", async ({ page, isMobile }) => {
    await login(page, admin.email!, admin.password!);
    await expect(page).toHaveURL(/\/panel$/);

    if (isMobile) {
      await page.getByRole("button", { name: "Abrir menú" }).click();
      const menu = page.getByRole("complementary", { name: "Menú de administración" });
      await menu.getByRole("link", { name: "Personal" }).click();
      await expect(page).toHaveURL(/\/personal$/);
      await expect(page.getByRole("button", { name: "Abrir menú" })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    } else {
      const sidebar = page.getByRole("complementary", { name: "Menú de administración" });
      await expect(sidebar.getByRole("link", { name: "Panel" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await sidebar.getByRole("link", { name: "Personal" }).click();
      await expect(page).toHaveURL(/\/personal$/);
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Personal");

    await page.locator("summary", { hasText: "Menú de usuario" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Sin sesión, el panel vuelve a pedir login.
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("vuelve al destino solicitado después de iniciar sesión", async ({ page }) => {
    await page.goto("/configuracion");
    await page.getByLabel("Correo electrónico").fill(admin.email!);
    await page.getByLabel("Contraseña").fill(admin.password!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/configuracion$/);
    await expect(page.getByLabel("Nombre comercial")).not.toHaveValue("");
  });
});

test.describe("colaborador con sesión", () => {
  test.skip(
    !collab.email || !collab.password,
    "Define E2E_COLLABORATOR_EMAIL y E2E_COLLABORATOR_PASSWORD",
  );

  test("entra a su checador y no puede abrir el panel", async ({ page }) => {
    await login(page, collab.email!, collab.password!);
    await expect(page).toHaveURL(/\/inicio$/);
    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");

    await page.goto("/panel");
    await expect(page).toHaveURL(/\/inicio$/);
  });
});
