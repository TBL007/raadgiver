import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Accessibility smoke tests for the public pages. Each page must have exactly
 * one h1 and no serious or critical axe violations.
 */

const publicPages = [
  "/",
  "/ressurser",
  "/personvern",
  "/tilgjengelighet",
  "/logg-inn",
];

for (const path of publicPages) {
  test(`${path} har ett h1 og ingen alvorlige axe-brudd`, async ({ page }) => {
    const response = await page.goto(path);

    expect(response?.status(), `${path} svarer`).toBeLessThan(400);
    await expect(page.locator("h1")).toHaveCount(1);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blocking = results.violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    );

    expect(
      blocking.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
        targets: violation.nodes.map((node) => node.target.join(" ")),
      })),
      `${path} skal ikke ha alvorlige axe-brudd`,
    ).toEqual([]);
  });
}

test("beskyttede sider sender anonyme til innlogging", async ({ page }) => {
  for (const path of ["/radgiver", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/logg-inn/);
  }
});

for (const path of ["/", "/logg-inn"]) {
  test(`${path} har ingen alvorlige axe-brudd på mobilbredde`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blocking = results.violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    );

    expect(
      blocking.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
        targets: violation.nodes.map((node) => node.target.join(" ")),
      })),
      `${path} skal ikke ha alvorlige axe-brudd på mobil`,
    ).toEqual([]);
  });
}
