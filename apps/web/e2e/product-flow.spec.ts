import { expect, test } from "@playwright/test";
import { onboard, runSession, typePassage, watchErrors } from "./helpers";

/**
 * The core journey (PRD §23 Phase 1 acceptance): a new visitor types on the
 * front page, gets a first diagnosis, completes a session and sees where they
 * stand.
 */
test("landing → set-up → first diagnosis → session → report → progress", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);

  // The front page is the product: type first, set up afterwards.
  await page.goto("/");
  await typePassage(page, { errorRate: 0 });
  await expect(page.getByTestId("landing-result")).toContainText(/\d+ WPM at \d+\.\d% accuracy/);
  await expect(page.getByTestId("landing-result")).toContainText("Z is still waiting");
  await page.getByRole("link", { name: "Set up my keyboard" }).click();
  await expect(page).toHaveURL(/onboarding/);

  await onboard(page);
  const diagnosis = page.getByTestId("first-diagnosis");
  await expect(diagnosis.getByTestId("result-big")).toHaveText(/^\d+WPM$/);
  await expect(diagnosis).toContainText(/Goal set to \d+ WPM/);
  await expect(diagnosis.getByTestId("board-news")).toContainText(/keys? (earned|are now|is now|reached)/);
  await expect(diagnosis.getByTestId("letter-speeds")).toContainText("Slowest letters");

  // One fixed session shape: two 1-minute parts, and no way to choose another.
  await page.goto("/session?minutes=10");
  await expect(page.getByTestId("session-open")).toContainText(/1 minute[\s\S]*Speed test[\s\S]*1 minute/);
  await runSession(page);
  const report = page.getByTestId("session-report");
  await expect(report.getByTestId("result-big")).toHaveText(/^\d+\.\dWPM$/);
  await expect(report).toContainText("Your first speed test");
  await report.getByText("Why: findings and skill profile").click();
  await expect(report).toContainText("Overall typing skill");

  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByTestId("journey-bar")).toBeVisible();
  await expect(page.getByTestId("start-main")).toHaveText(/Start today's session/);

  // A second test is compared with the first, and only with it.
  await runSession(page, 65);
  await expect(page.getByTestId("session-report")).toContainText(/Up \d+\.\d from \d+\.\d last time/);

  // The old address still works.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/progress/);
  await expect(page.getByTestId("current-speed")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Milestones" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("a plan from the stuck page becomes the practice minute, rules included", async ({ page }) => {
  test.setTimeout(90_000);
  await onboard(page);
  await runSession(page);
  await page.goto("/stuck");
  await expect(page.getByTestId("stuck-report")).toBeVisible();
  // Whichever cause ranks first for this typist, store a strict plan: that is
  // the one whose rules are easiest to observe.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("typing-trainer");
        open.onsuccess = () => {
          const tx = open.result.transaction("kv", "readwrite");
          tx.objectStore("kv").put({
            key: "activePlan",
            value: {
              prescription: {
                title: "No going back", policy: "strict", findingCause: "backspace_overhead", blockKind: "target",
                stage: 2, targets: [], minutes: 1, visibility: "keyboard_hidden", note: "",
              },
              sessionsLeft: 4, startedAt: 0,
            },
          });
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.goto("/session");
  await expect(page.getByTestId("session-open")).toContainText("No going back");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByTestId("typing-surface")).toBeVisible();
  const wrong = await page.evaluate(() => {
    const c = (window as unknown as { __typing: { targetText: string } }).__typing;
    return c.targetText[0] === "q" ? "w" : "q";
  });
  await page.keyboard.press(wrong);
  await page.keyboard.press(wrong);
  const at = await page.evaluate(() => (window as unknown as { __typing: { cursorIndex: number } }).__typing.cursorIndex);
  expect(at).toBe(0); // the caret waits for the right key
});

test("opening a session and leaving uses nothing up", async ({ page }) => {
  await onboard(page);
  await page.goto("/session");
  await expect(page.getByTestId("session-open")).toBeVisible();
  await page.goto("/progress");
  await expect(page.locator("tbody tr").filter({ hasText: "Session" })).toHaveCount(0);
});
