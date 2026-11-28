import { expect, test } from "@playwright/test";

// Mapa de pantallas (Doc 04 §2): ruta → título h1 esperado
const pantallas: Array<[string, string | RegExp]> = [
  ["/login", "Iniciar sesión"],
  ["/registro", "Registrar mi empresa"],
  ["/recuperar", "Recuperar contraseña"],
  ["/inicio", "Checador Digital"],
  ["/historial", "Mi historial"],
  ["/perfil", "Mi perfil"],
  ["/panel", "Panel de control"],
  ["/personal", "Personal"],
  ["/sucursales", "Sucursales"],
  ["/horarios", "Horarios"],
  ["/configuracion", "Configuración"],
  ["/incidencias", "Incidencias"],
  ["/reportes", "Reportes"],
  ["/qr", "Pantalla QR"],
  ["/offline", "Sin conexión"],
];

for (const [ruta, titulo] of pantallas) {
  test(`${ruta} responde 200 y muestra «${titulo}»`, async ({ page }) => {
    const res = await page.goto(ruta);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
    await expect(page).toHaveTitle(/Checador Digital/);
  });
}

test("colaborador: navegación inferior con página actual marcada", async ({ page }) => {
  await page.goto("/inicio");
  const nav = page.getByRole("navigation", { name: "Navegación principal" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Historial" }).click();
  await expect(page).toHaveURL(/\/historial$/);
  await expect(nav.getByRole("link", { name: "Historial" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("colaborador: el botón de registro está deshabilitado y explica por qué", async ({ page }) => {
  await page.goto("/inicio");
  const boton = page.getByRole("button", { name: /Registrar entrada/ });
  await expect(boton).toBeDisabled();
  await expect(boton).toHaveAccessibleDescription(/prompt 06/);
});

test("administrador: sidebar en escritorio, menú hamburguesa en móvil", async ({
  page,
  isMobile,
}) => {
  await page.goto("/panel");
  const sidebar = page.getByRole("complementary", { name: "Menú de administración" });
  const hamburguesa = page.getByRole("button", { name: "Abrir menú" });

  if (isMobile) {
    await expect(sidebar).toBeHidden();
    await expect(hamburguesa).toBeVisible();
    await hamburguesa.click();
    const menu = page.getByRole("complementary", { name: "Menú de administración" });
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Personal" }).click();
    await expect(page).toHaveURL(/\/personal$/);
    await expect(page.getByRole("button", { name: "Abrir menú" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  } else {
    await expect(sidebar).toBeVisible();
    await expect(hamburguesa).toBeHidden();
    await expect(sidebar.getByRole("link", { name: "Panel" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await sidebar.getByRole("link", { name: "Sucursales" }).click();
    await expect(page).toHaveURL(/\/sucursales$/);
  }
});

test("las pantallas con datos de ejemplo lo indican", async ({ page }) => {
  await page.goto("/panel");
  await expect(page.getByText(/Datos de ejemplo/).first()).toBeVisible();
});
