// Your own pans (doc §8): add one from the scale sheet and from the editor, then
// edit and delete it on the Your pans page.
import { expect, test } from "@playwright/test";
import { signUp, uniqueEmail } from "./helpers";
import { seedBrownies } from "./seed";

const field = (page: import("@playwright/test").Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true });

test("a pan added from the scale sheet is picked and scales the recipe", async ({ page }) => {
  const email = uniqueEmail("pan-sheet");
  await signUp(page, email);
  const id = await seedBrownies(email);
  await page.goto(`/recipes/${id}`);

  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("tab", { name: "Pan" }).click();
  await page.getByRole("button", { name: "Add a pan" }).click();
  await expect(page.getByRole("heading", { name: "Add a pan" })).toBeVisible();

  // Round is the default; the name follows the size until it's typed
  await field(page, "Across").fill("10");
  await expect(field(page, "Name")).toHaveValue("10 in round");
  await expect(page.getByRole("dialog").getByText("×1.23")).toBeVisible(); // (10/9)² against the 9 in round
  await page.getByRole("button", { name: "Save and use it" }).click();

  // back in the Pan grid, with the new pan checked
  await expect(page.getByRole("radio", { name: /10 in round, 78.5 in² · ×1.23/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/\?mode=pan&pan=[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Scale factor").filter({ visible: true })).toHaveText("×1.23");

  // and it survives a reload, from the database
  await page.reload();
  await expect(page.getByLabel("Scale factor").filter({ visible: true })).toHaveText("×1.23");
});

test("the form says what's missing before saving", async ({ page }) => {
  const email = uniqueEmail("pan-errors");
  await signUp(page, email);
  await page.goto("/pans");
  await page.getByRole("button", { name: "Add a pan" }).click();
  await page.getByRole("radio", { name: "Square or rectangle" }).click();
  await field(page, "Width").fill("nine");
  await page.getByRole("button", { name: "Save pan" }).click();
  await expect(page.getByText("Use a number of inches, like 9 or 9.5.")).toBeVisible();
  await expect(page.getByText("Enter a size.")).toBeVisible();
});

test("a pan added in the editor is picked; Your pans edits and deletes it", async ({ page }) => {
  await signUp(page, uniqueEmail("pan-editor"));
  await page.goto("/recipes/new");
  await field(page, "Title").fill("Tray bake");
  await field(page, "Pan").selectOption({ label: "Add a pan…" });
  await page.getByRole("radio", { name: "Square or rectangle" }).click();
  await page.getByRole("button", { name: "Cm" }).click();
  await field(page, "Width").fill("20");
  await field(page, "Length").fill("30");
  await expect(field(page, "Name")).toHaveValue("20×30 cm rectangle");
  await field(page, "Name").fill("Grandma's tray");
  await page.getByRole("button", { name: "Save and use it" }).click();
  await expect(field(page, "Pan").locator("option:checked")).toHaveText("Grandma's tray");

  await field(page, "Ingredient").first().fill("flour");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Grandma's tray").filter({ visible: true }).first()).toBeVisible();

  await page.goto("/pans");
  const row = page.getByRole("listitem").filter({ hasText: "Grandma's tray" });
  await expect(row).toContainText("Used by 1 recipe");
  await page.getByRole("button", { name: "Edit Grandma's tray" }).click();
  await expect(field(page, "Width")).toHaveValue("7.9"); // shown in inches: 20 cm
  await field(page, "Name").fill("Big tray");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Big tray" })).toBeVisible();

  await page.getByRole("button", { name: "Delete Big tray" }).click();
  await expect(page.getByText("1 recipe uses this pan. It will have no pan")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No pans of your own yet.")).toBeVisible();
});
