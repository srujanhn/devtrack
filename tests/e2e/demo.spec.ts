import { expect, test, type Page } from "@playwright/test";

const column = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("a visitor opens the demo and sees a change live in a second tab", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("link", { name: "Projects", exact: true }).first().click();
  await page.getByRole("link", { name: /Customer portal/ }).first().click();
  await expect(column(page, "To do").locator("article")).toHaveCount(2);

  const second = await context.newPage();
  await second.goto(page.url());
  const press = async (key: string) => {
    await second.keyboard.press(key);
    await second.waitForTimeout(250); // The card glides to its new place.
  };
  const card = second.getByRole("button", { name: /^WEB-4 / });
  await expect(card).toBeVisible();
  await card.focus();
  await press("Space");
  await press("ArrowRight");
  await press("Space");
  await expect(column(second, "In progress").locator("article")).toHaveCount(3);
  await expect(column(page, "In progress").locator("article")).toHaveCount(3);
});
