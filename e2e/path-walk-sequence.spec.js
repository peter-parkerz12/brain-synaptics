import { expect, test } from "@playwright/test";

async function prepareDamagedAlternative(page) {
  await page.goto("/", { waitUntil: "networkidle" });
  const trauma = page.getByRole("button", { name: /SIMULATE TRAUMA: B-C/i });
  await expect(trauma).toBeEnabled();
  await trauma.click();
  await expect(page.locator(".state-chip-technical")).toHaveText("S1 · DAMAGED");
  await page.locator("details.advanced-simulation").evaluate((el) => el.setAttribute("open", ""));
  await page.getByRole("button", { name: /ANALYSE NETWORK/i }).click();
  await expect(page.locator(".state-chip-technical")).toHaveText("S2 · ANALYSED", {
    timeout: 15_000,
  });
}

function extractEventTypes(events) {
  return events.filter((e) => e.type !== "complete").map((e) => e.type);
}

function extractNodeIds(events) {
  return events.filter((e) => e.type === "node").map((e) => e.id);
}

function extractEdgeIds(events) {
  return events.filter((e) => e.type === "edge").map((e) => e.id);
}

test.describe("path walk presentation sequence", () => {
  test("logs strict node-edge order on first plasticity presentation", async ({ page }) => {
    test.setTimeout(90_000);
    await prepareDamagedAlternative(page);
    await page.getByRole("button", { name: /SIMULATE NEUROPLASTICITY/i }).click();
    await expect(page.getByText("PLASTICITY RUN")).toBeVisible();

    await expect
      .poll(
        async () => {
          const events = await page.evaluate(() => window.__PATH_WALK_EVENTS__ ?? []);
          return events.some((e) => e.type === "complete");
        },
        { timeout: 25_000 },
      )
      .toBe(true);

    const events = await page.evaluate(() => window.__PATH_WALK_EVENTS__ ?? []);
    expect(extractNodeIds(events)).toEqual(["A", "D", "E", "F"]);
    expect(extractEdgeIds(events)).toEqual(["A-D", "D-E", "E-F"]);
    expect(extractEventTypes(events)).toEqual([
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "edge",
      "node",
    ]);
  });
});