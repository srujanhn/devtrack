import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const refs = (page: Page, column: string) =>
  page.getByRole("region", { name: column, exact: true }).locator("article .font-mono");
const card = (page: Page, ref: string) => page.getByRole("button", { name: new RegExp(`^${ref} `) });

/** A board with eight cards in To do and nothing anywhere else. */
test.beforeEach(async ({ page }) => {
  const post = async (path: string, data: object) => {
    const response = await page.request.post(path, { data });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post("/api/auth/register", { name: "Asha", email: `${randomUUID()}@example.com`, password: "correct horse" });
  const team = await post("/api/teams", { name: "Platform" });
  const project = await post(`/api/teams/${team.id}/projects`, { name: "Website", key: "WEB" });
  for (let i = 1; i <= 8; i++) await post(`/api/projects/${project.id}/tasks`, { title: `Task ${i}` });
  await page.goto(`/projects/${project.id}`);
  await expect(refs(page, "To do")).toHaveCount(8);
});

test("a card can be dropped anywhere in an empty column", async ({ page }) => {
  const from = (await card(page, "WEB-2").boundingBox())!;
  const to = (await page.getByRole("region", { name: "In review", exact: true }).boundingBox())!;
  await page.mouse.move(from.x + 30, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 15 });
  await page.mouse.up();
  await expect(refs(page, "In review")).toHaveText(["WEB-2"]);
  await page.reload();
  await expect(refs(page, "In review")).toHaveText(["WEB-2"]);
});

test("cards move with the keyboard", async ({ page }) => {
  const press = async (key: string) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(250); // The card glides to its new place.
  };
  await card(page, "WEB-3").focus();
  await press("Space");
  await press("ArrowRight");
  await press("ArrowRight");
  await press("ArrowLeft");
  await press("Space");
  await expect(refs(page, "In progress")).toHaveText(["WEB-3"]);

  await card(page, "WEB-1").focus();
  await press("Space");
  await press("ArrowDown");
  await press("Space");
  await expect(refs(page, "To do").first()).toHaveText("WEB-2");
  await expect(refs(page, "To do").nth(1)).toHaveText("WEB-1");
});

test("a drag that ends at once doesn't freeze the board", async ({ page }) => {
  // Pressed, moved and released before the page can redraw.
  await card(page, "WEB-4").evaluate((element) => {
    const { x, y } = element.getBoundingClientRect();
    const fire = (type: string, target: EventTarget, clientX: number) =>
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, clientX, clientY: y + 20 }),
      );
    fire("mousedown", element, x + 30);
    fire("mousemove", document, x + 60);
    fire("mouseup", document, x + 60);
  });

  // Someone else moves a card.
  const projectId = page.url().split("/").pop();
  const { tasks } = await (await page.request.get(`/api/projects/${projectId}/tasks`)).json();
  const id = tasks.find((task: { title: string }) => task.title === "Task 5").id;
  await page.request.post(`/api/tasks/${id}/move`, { data: { status: "in_review", beforeId: null } });
  await expect(refs(page, "In review")).toHaveText(["WEB-5"]);
});
