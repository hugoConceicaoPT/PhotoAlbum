import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalOverflow, mockApi, signIn, trackErrors } from "../support/helpers";

// Each test runs in both the "desktop" (1280) and "mobile" (390) projects.

test.describe("signed-out pages", () => {
  test("Home renders, has no overflow and passes axe", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(errors).toEqual([]);
  });

  test("Login renders its form and passes axe", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('input[type="email"], input[name="email"], input[id*="email" i]').first()).toBeVisible();
    await expect(page.locator('input[type="password"]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(errors).toEqual([]);
  });

  test("Register renders its form and passes axe", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/registar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('input[type="password"]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(errors).toEqual([]);
  });

  test("Albums redirects a signed-out visitor to Login", async ({ page }) => {
    await page.goto("/Albums");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("signed-in Albums page (stubbed auth, mocked API)", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("lists albums, has no overflow and passes axe", async ({ page }) => {
    await mockApi(page, "albums");
    const errors = trackErrors(page);
    await page.goto("/Albums");
    await expect(page.getByText("Férias de Verão")).toBeVisible();
    await expect(page.getByText("Aniversário")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(errors).toEqual([]);
  });

  test("search filters albums", async ({ page }) => {
    await mockApi(page, "albums");
    await page.goto("/Albums");
    await expect(page.getByText("Férias de Verão")).toBeVisible();
    await page.getByRole("searchbox").or(page.getByRole("textbox")).first().fill("ferias");
    await expect(page.getByText("Aniversário")).toHaveCount(0);
    await expect(page.getByText("Férias de Verão")).toBeVisible();
  });

  test("empty state passes axe", async ({ page }) => {
    await mockApi(page, "empty");
    await page.goto("/Albums");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Férias de Verão")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
  });

  test("API error state passes axe", async ({ page }) => {
    await mockApi(page, "error");
    // The app logs the failed request itself (console.error) and the browser logs the 500: expected here.
    const errors = trackErrors(page, [/Failed to (load|fetch)/i, /status of 500/i]);
    await page.goto("/Albums");
    await expect(page.getByRole("alert").or(page.getByRole("status")).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(errors).toEqual([]);
  });
});
