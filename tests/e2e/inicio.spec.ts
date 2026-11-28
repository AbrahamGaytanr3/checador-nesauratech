import { expect, test } from "@playwright/test";

test("la página inicial responde y muestra el nombre del producto", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Checador Digital/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Checador Digital");
  await expect(page.getByText("NesAura Tech")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
});
