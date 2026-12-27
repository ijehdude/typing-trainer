import { expect, type Page } from "@playwright/test";

/**
 * A typist for tests. Key events carry timestamps that run faster than the
 * clock, so a minute of typing at a human pace takes about a second and every
 * number on screen stays realistic.
 */
export async function typePassage(
  page: Page,
  { wpm = 55, errorRate = 0.02, max = 1e9, perFrame = 6 }: { wpm?: number; errorRate?: number; max?: number; perFrame?: number } = {},
): Promise<number> {
  await page.waitForFunction(() => {
    const c = (window as unknown as { __typing?: { isDone: boolean } }).__typing;
    return c !== undefined && !c.isDone;
  });
  return page.evaluate(
    ({ wpm, errorRate, max, perFrame }) =>
      new Promise<number>((resolve) => {
        const w = window as unknown as {
          __typing: { targetText: string; cursorIndex: number; isDone: boolean };
          __clock?: number;
        };
        const c = w.__typing;
        const el = document.querySelector('[data-testid="typing-surface"]')!;
        let seed = 7;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        let t = Math.max(w.__clock ?? 0, performance.now()) + 50;
        let n = 0;
        const code = (ch: string) =>
          /[a-z]/i.test(ch) ? `Key${ch.toUpperCase()}` : ch === " " ? "Space" : ch === "\n" ? "Enter" : "Quote";
        const send = (key: string) => {
          const e = new KeyboardEvent("keydown", {
            key: key === "\n" ? "Enter" : key, code: code(key), bubbles: true, cancelable: true,
          });
          Object.defineProperty(e, "timeStamp", { value: t });
          el.dispatchEvent(e);
        };
        const frame = () => {
          for (let i = 0; i < perFrame; i++) {
            if (c.isDone || n >= max) {
              w.__clock = t;
              resolve(n);
              return;
            }
            const ch = c.targetText[c.cursorIndex]!;
            t += (12_000 / wpm) * (0.75 + rand() * 0.5);
            send(rand() < errorRate && c.cursorIndex > 0 ? (ch === "e" ? "r" : "e") : ch);
            n++;
          }
          requestAnimationFrame(frame);
        };
        frame();
      }),
    { wpm, errorRate, max, perFrame },
  );
}

/** Set-up as someone who can type, through to the first diagnosis. */
export async function onboard(page: Page): Promise<void> {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "Start the 90 seconds" }).click();
  for (let part = 1; part <= 3; part++) {
    await expect(page.getByText(`Part ${part} of 3`)).toBeVisible();
    await typePassage(page);
  }
  await expect(page.getByTestId("first-diagnosis")).toBeVisible({ timeout: 20_000 });
}

/** One whole session, from its opening page to the report. */
export async function runSession(page: Page, wpm = 55): Promise<void> {
  await page.goto("/session");
  await expect(page.getByTestId("session-open")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await typePassage(page, { wpm });
  await expect(page.getByTestId("block-boundary")).toBeVisible();
  const on = page.getByRole("button", { name: "On to the speed test" });
  await expect(on).toHaveAttribute("aria-disabled", "false");
  await on.click();
  await expect(page.getByText("Part 2 of 2")).toBeVisible();
  await typePassage(page, { wpm });
  await expect(page.getByTestId("session-report")).toBeVisible({ timeout: 20_000 });
}

/** Any uncaught error or React complaint fails the test that saw it. */
export function watchErrors(page: Page): string[] {
  const seen: string[] = [];
  page.on("pageerror", (e) => seen.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) seen.push(m.text());
  });
  return seen;
}
