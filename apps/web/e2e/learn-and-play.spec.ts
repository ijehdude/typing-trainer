import { expect, test, type Page } from "@playwright/test";
import { onboard, typePassage, watchErrors } from "./helpers";

async function meetTheKeys(page: Page): Promise<void> {
  const meet = page.getByTestId("meet");
  await expect(meet).toBeVisible();
  for (let i = 0; i < 80 && (await meet.isVisible()); i++) {
    const want = await meet.getAttribute("data-want", { timeout: 1000 }).catch(() => null);
    if (want === null) break;
    await page.keyboard.press(want);
  }
}

async function continueTo(page: Page): Promise<void> {
  const next = page.getByRole("button", { name: "Continue" });
  await expect(next).toHaveAttribute("aria-disabled", "false");
  await next.click();
}

test("a beginner goes straight to the first lesson and is only given letters they know", async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.goto("/onboarding");
  await page.getByRole("radio", { name: /I look at the keys/ }).check({ force: true });
  await page.getByRole("button", { name: "Start the first lesson" }).click();
  await expect(page).toHaveURL(/learn\/keys-1/);

  await page.getByRole("button", { name: "Begin" }).click();
  await meetTheKeys(page);
  for (let step = 0; step < 2; step++) {
    await continueTo(page);
    await expect(page.getByTestId("typing-surface")).toBeVisible();
    const text = await page.evaluate(() => (window as unknown as { __typing: { targetText: string } }).__typing.targetText);
    expect(text).toMatch(/^[asdfg ]+$/);
    await typePassage(page, { wpm: 20, errorRate: 0 });
  }
  const report = page.getByTestId("lesson-report");
  await expect(report).toContainText("That is every mark for this lesson.");
  await expect(report.getByRole("link", { name: /Next: Home row, right hand/ })).toBeVisible();

  await page.goto("/");
  await expect(page.getByTestId("start-main")).toHaveText(/Next lesson/);
  await page.goto("/session");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByTestId("board")).toBeVisible(); // faint, but there
  const text = await page.evaluate(() => (window as unknown as { __typing: { targetText: string } }).__typing.targetText);
  expect(text).not.toMatch(/[zxqvbp]/);
  expect(errors).toEqual([]);
});

test("the daily passage can be raced against today's best", async ({ page }) => {
  await onboard(page);
  await page.goto("/daily");
  await typePassage(page, { errorRate: 0 });
  const report = page.getByTestId("daily-report");
  await expect(report).toContainText("First try today");
  await expect(report.getByRole("button", { name: "Copy result to share" })).toBeVisible();
  const again = page.getByRole("button", { name: "Race your best" });
  await expect(again).toHaveAttribute("aria-disabled", "false");
  await again.click();
  await expect(page.locator(".tc-ghost")).toBeAttached();
  await typePassage(page, { wpm: 70, errorRate: 0 });
  await expect(report).toContainText(/New best, \d+\.\d WPM better than \d+\.\d/);
});

test.describe("games start, end and record a result", () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = watchErrors(page);
    await onboard(page);
  });
  test.afterEach(async ({ page }) => {
    await page.goto("/play");
    await expect(page.getByText("Not played yet")).toHaveCount(3);
    expect(errors).toEqual([]);
  });

  test("Flawless ends on the first wrong key", async ({ page }) => {
    await page.goto("/play/flawless");
    await typePassage(page, { max: 60, errorRate: 0 });
    await page.keyboard.press("#");
    await expect(page.getByTestId("result-big")).toHaveText("60clean characters");
  });

  test("Outrun ends when the chaser arrives", async ({ page }) => {
    await page.goto("/play/outrun");
    await typePassage(page, { max: 12, errorRate: 0, perFrame: 1 });
    await expect(page.getByTestId("run-report")).toContainText(/Caught after \d+ seconds/, { timeout: 25_000 });
  });

  test("Reflex times every letter", async ({ page }) => {
    await page.goto("/play/reflex");
    const reflex = page.getByTestId("reflex");
    await expect(reflex).toBeVisible();
    await page.keyboard.press("Space");
    for (let i = 0; i < 40; i++) {
      const want = await reflex.getAttribute("data-want", { timeout: 1000 }).catch(() => null);
      if (want === null) break;
      await page.keyboard.press(want);
    }
    await expect(page.getByTestId("result-big")).toHaveText(/^\d+ms, median$/);
  });

  test("Downpour counts cleared words and ends when the lives are gone", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/play/downpour");
    await expect(page.getByTestId("downpour")).toBeVisible();
    await page.keyboard.press("Space");
    let cleared = 0;
    for (let i = 0; i < 60 && cleared < 2; i++) {
      const word = await page.evaluate(() => (window as unknown as { __downpour: { wanted(): string | null } }).__downpour.wanted());
      if (word) {
        await page.keyboard.type(word);
        cleared++;
      }
      await page.waitForTimeout(100);
    }
    await expect(page.getByTestId("run-report")).toContainText("2words cleared", { timeout: 40_000 }); // the rest land
  });
});
