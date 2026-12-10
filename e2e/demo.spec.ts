// The landing page and the read-only demo (doc §3.13). Needs DEMO_EMAIL/DEMO_PASSWORD in the
// dev server's env (.env.local); the demo is reseeded first.
import { execSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test.beforeAll(() => {
  execSync("pnpm demo:seed", { stdio: "ignore", timeout: 120_000 });
});

const amount = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("listitem").filter({ hasText: name }).locator("span").first();

test("a signed-out visitor can scale the sample on the landing page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Recipes that scale." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Butterscotch cake" })).toBeVisible();

  await page.getByRole("button", { name: "2×" }).click();
  await expect(page.getByRole("button", { name: "2×" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Metric" }).click();
  await expect(amount(page, "all-purpose flour")).toHaveText("360 g");
  await expect(page.getByText("4 eggs")).toBeVisible();
  // the landing URL isn't a recipe link: state stays in the page
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole("button", { name: "Reset to original" }).click();
  await expect(amount(page, "all-purpose flour")).toHaveText("1½ cups");
});

test("the demo opens read-only", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo" }).first().click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByText("Look around: changes aren’t saved.")).toBeVisible();
  await expect(page.getByText("6 recipes")).toBeVisible();
  await expect(page.getByRole("button", { name: "New" })).toHaveCount(0);

  await page.getByRole("link", { name: /Butterscotch cake/ }).click();
  await expect(page.getByRole("heading", { name: "Butterscotch cake" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Butterscotch cake/ })).toBeVisible();
  await page.getByRole("button", { name: "3×" }).click();
  await expect(page).toHaveURL(/mode=factor&f=3/);
  await page.getByRole("button", { name: "Recipe options" }).click();
  await expect(page.getByRole("menuitem", { name: "Copy link to this view" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Edit recipe" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: /Delete/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // the editor and import pages send the demo back to the list
  await page.goto("/recipes/new");
  await expect(page).toHaveURL(/\/recipes$/);
  await page.goto("/recipes/import");
  await expect(page).toHaveURL(/\/recipes$/);

  // signing out of the shared account is local, and returns to the landing page
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the demo banner's Sign up leaves the demo for the sign-up form", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo" }).first().click();
  await expect(page).toHaveURL(/\/recipes$/);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/signup$/);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test("the recipe's instrument stays in view beside the method (doc §8)", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open the demo" }).first().click();
    await expect(page).toHaveURL(/\/recipes$/);
    await page.getByRole("link", { name: /Butterscotch cake/ }).click();
    await page.getByRole("heading", { name: "Method" }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 2000);
    await expect(page.getByRole("button", { name: "2×" })).toBeInViewport();
    await page.getByRole("button", { name: "2×" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "all-purpose flour" }).locator("span").first()).toHaveText("3 cups");
  });
});

test("tapping the cover photo shows it whole (doc §8)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo" }).first().click();
  await expect(page).toHaveURL(/\/recipes$/);
  await page.getByRole("link", { name: /Red velvet cake/ }).click();
  await page.getByRole("button", { name: "Open photo: A slice of red velvet cake with white frosting" }).click();
  const viewer = page.getByRole("dialog", { name: "A slice of red velvet cake with white frosting" });
  await expect(viewer.getByRole("img")).toBeVisible();
  await expect(viewer.getByRole("img")).toHaveCSS("object-fit", "contain");
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
});
