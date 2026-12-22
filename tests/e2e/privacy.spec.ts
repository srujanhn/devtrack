import { expect, test } from "@playwright/test";

// Google only lets everyone sign in when the app has a public privacy page.
test("the privacy page opens without signing in", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { name: "Deleting your data" })).toBeVisible();
});
