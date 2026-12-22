import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function register(page: Page, name: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(`${name.toLowerCase()}-${randomUUID()}@example.com`);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
}

const column = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("two people run a project together, live", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // Asha signs up, and makes a team and a project.
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await register(page, "Asha");
  await page.getByLabel("Team name").fill("Platform");
  await page.getByRole("button", { name: "Create team" }).click();
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Website");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Website" })).toBeVisible();
  const board = page.url();

  // She invites Ben, who joins from his own browser.
  await page.getByRole("link", { name: "Team" }).click();
  await page.getByRole("button", { name: "Invite people" }).click();
  await page.getByRole("button", { name: "Create invite link" }).click();
  const invite = await page.getByLabel("Invite link", { exact: true }).last().inputValue();
  const ben = await (await browser.newContext()).newPage();
  await ben.goto(invite);
  await ben.getByRole("link", { name: "Create an account" }).click();
  await register(ben, "Ben");
  await ben.getByRole("button", { name: /^Join as/ }).click();
  await expect(ben.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // Asha gives him a task, and it shows up without a reload.
  await page.goto(board);
  await page.getByRole("button", { name: "New task in To do" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Title").fill("Write the landing page");
  await form.getByLabel("Assignee").selectOption({ label: "Ben" });
  await form.getByRole("button", { name: "Create task" }).click();
  await expect(ben.getByText("Asha assigned you WEB-1").first()).toBeVisible();
  await expect(ben.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
  await expect(ben.getByRole("button", { name: /Write the landing page/ })).toBeVisible();

  // Asha drags it to In progress; Ben watches it move.
  await ben.goto(board);
  await expect(column(ben, "To do").getByText("WEB-1")).toBeVisible();
  const card = column(page, "To do").getByRole("button", { name: /WEB-1/ });
  const from = (await card.boundingBox())!;
  const to = (await column(page, "In progress").boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 90, { steps: 12 });
  await page.mouse.up();
  await expect(column(page, "In progress").getByText("WEB-1")).toBeVisible();
  await expect(column(ben, "In progress").getByText("WEB-1")).toBeVisible();
  await page.reload();
  await expect(column(page, "In progress").getByText("WEB-1")).toBeVisible();

  // Ben logs time and comments; the timesheet has it.
  await column(ben, "In progress").getByRole("button", { name: /WEB-1/ }).click();
  const drawer = ben.getByRole("dialog");
  await drawer.getByLabel("Time spent").fill("1h 30m");
  await drawer.getByRole("button", { name: "Log time" }).click();
  await expect(drawer.getByText("1h 30m logged, 1h 30m by you")).toBeVisible();
  await drawer.getByLabel("Write a comment").fill("First draft is up");
  await drawer.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(drawer.getByText("First draft is up")).toBeVisible();
  await expect(page.getByText("Ben commented on WEB-1").first()).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toBeHidden();
  await ben.getByRole("link", { name: "Timesheets" }).click();
  await expect(ben.getByText("1h 30m in total")).toBeVisible();

  // The other pages load with real data in them.
  await page.getByRole("link", { name: "Reports" }).click();
  await expect(page.getByText("Time per person")).toBeVisible();
  await page.getByRole("link", { name: "Calendar" }).click();
  await expect(page.getByText("Tasks on the day they are due.")).toBeVisible();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("button", { name: /Write the landing page/ })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(errors).toEqual([]);
});
