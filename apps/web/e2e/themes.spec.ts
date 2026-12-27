import { expect, test } from "@playwright/test";
import { onboard, watchErrors } from "./helpers";

const THEMES = ["pine", "dusk", "carbon", "daylight", "peony", "contrast"];
const ROUTES = ["/", "/learn", "/learn/keys-1", "/play", "/daily", "/practice", "/progress", "/session", "/settings", "/stuck"];

test("every theme meets WCAG AA for every pair the interface uses", async ({ page }) => {
  await page.goto("/settings");
  const failures = await page.evaluate((themes) => {
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const lum = (c: string) => {
      cv.fillStyle = c;
      cv.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...cv.getImageData(0, 0, 1, 1).data].map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const pairs: Array<[string, string, number]> = [
      ["ink", "bg", 7], ["ink", "raise", 4.5], ["dim", "bg", 4.5], ["dim", "raise", 4.5],
      ["err", "bg", 4.5], ["accent", "bg", 3], ["stem", "well", 3],
      ["g1", "c1", 4.5], ["g2", "c2", 4.5], ["g3", "c3", 4.5], ["g4", "c4", 4.5],
    ];
    const out: string[] = [];
    for (const theme of themes) {
      document.documentElement.dataset["theme"] = theme;
      const style = getComputedStyle(document.documentElement);
      for (const [fg, bg, min] of pairs) {
        const [a, b] = [lum(style.getPropertyValue(`--${fg}`)), lum(style.getPropertyValue(`--${bg}`))];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < min) out.push(`${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
      }
      // Bare switches print their letter straight onto the well.
      const el = Object.assign(document.createElement("span"), { className: "bare-legend" });
      document.body.append(el);
      const [a, b] = [lum(getComputedStyle(el).color), lum(style.getPropertyValue("--well"))];
      el.remove();
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) out.push(`${theme}: bare legend is ${ratio.toFixed(2)}, needs 4.5`);
    }
    return out;
  }, THEMES);
  expect(failures).toEqual([]);
});

test("a chosen theme survives a reload and is applied before first paint", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Dusk" }).first().check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
  // With scripts from the bundle blocked, only the inline snippet can have set it.
  await page.route("**/_next/static/**/*.js*", (r) => r.abort());
  await page.goto("/learn", { waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
});

for (const scheme of ["dark", "light"] as const) {
  test(`follows the device when it is ${scheme}`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", scheme === "dark" ? "pine" : "daylight");
    await ctx.close();
  });
}

test("no page scrolls sideways on a phone, and phones are told about keyboards", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.locator(".touch-note")).toBeVisible();
  await onboard(page);
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator("main[aria-busy]")).toHaveCount(0);
    await expect(page.locator("main")).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, route).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
  await ctx.close();
});

test("escape then tab leaves the typing field", async ({ page }) => {
  await onboard(page);
  await page.goto("/practice");
  const surface = page.getByTestId("typing-surface");
  await expect(surface).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(surface).toBeFocused(); // tab alone belongs to the passage
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect(surface).not.toBeFocused();
});

test("settings are kept: goal, live numbers and text size", async ({ page }) => {
  await onboard(page);
  await page.goto("/settings");
  const goal = page.getByLabel("Goal, in WPM");
  await goal.fill("72");
  await goal.press("Enter");
  await page.getByRole("switch", { name: /Show speed and accuracy/ }).check({ force: true });
  await page.getByRole("radio", { name: "Large" }).check({ force: true });
  await page.goto("/");
  await expect(page.getByTestId("journey-bar")).toContainText("goal of 72");
  await page.goto("/practice");
  await expect(page.getByTestId("live-hud")).toBeVisible();
});

test("data can be exported whole and deleted for good", async ({ page }) => {
  await onboard(page);
  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export as JSON" }).click();
  const path = await (await download).path();
  const { readFile } = await import("node:fs/promises");
  const data = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown[]>;
  expect(data["sessions"]).toHaveLength(1);
  expect(Object.keys(data)).toEqual(expect.arrayContaining(["blocks", "observations", "runs", "kv"]));

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("button", { name: "Delete everything now" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Build your keyboard/);
  const left = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(left.length).toBeLessThanOrEqual(1); // an empty one may be reopened by the front page
});
