import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const title = (page: Page) => page.locator("h1");
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".missed li").first()).toBeVisible({ timeout: 15_000 });
});

test("the first view shows what the model misses and passes the accessibility check", async ({ page }) => {
  await expect(title(page)).toHaveText("107 dangerous recalls slip by");
  await expect(page.locator(".big")).toContainText("%");
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("reading everything misses nothing", async ({ page }) => {
  await page.getByRole("slider").focus();
  await page.keyboard.press("End");
  await expect(title(page)).toHaveText("Read everything, miss nothing");
});
test("each kind of recall can be judged alone", async ({ page }) => {
  await page.getByRole("button", { name: "Drugs" }).click();
  await expect(title(page)).not.toContainText("107");
  await expect(page.locator(".field.read > p")).toContainText("dangerous");
});
test("the list of misses can grow", async ({ page }) => {
  await page.getByRole("button", { name: "Show 12 more" }).click();
  await expect(page.locator(".missed li")).toHaveCount(18);
});
test("a new recall is scored as it is typed", async ({ page }) => {
  await page.getByRole("button", { name: "Food" }).nth(1).click();
  await page.getByLabel("What is being recalled").fill("Soft cheese");
  await page.getByLabel("Why").fill("Product is contaminated with Listeria monocytogenes.");
  await expect(page.locator(".verdict")).toContainText("Read it now.");
  await expect(page.locator(".verdict")).toContainText("listeria");
  await page.getByLabel("Why").fill("Three deaths were reported.");
  await expect(page.locator(".verdict")).toContainText("whatever the score");
  await page.getByLabel("Why").fill("");
  await expect(page.locator(".verdict")).toContainText("Write a reason");
});
