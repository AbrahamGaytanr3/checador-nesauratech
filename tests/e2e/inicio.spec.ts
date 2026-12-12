import { expect, test } from "@playwright/test";

test("la página inicial responde y muestra el nombre del producto", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Checador Digital/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Checador Digital");
  await expect(page.getByRole("link", { name: "Solicitar alta de mi empresa" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
});

test("los estilos de Tailwind se aplican (color primario en el título)", async ({ page }) => {
  await page.goto("/");
  const color = await page
    .getByRole("heading", { level: 1 })
    .evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe("rgb(13, 59, 102)"); // --color-primary-dark #0D3B66
});
