import { expect, test } from "@playwright/test";
import { onboard, runSession } from "./helpers";

/**
 * People arrive with a version 1 database: no runs table, no key stats, no
 * saved levels. Their keyboard is rebuilt from stored keystrokes, so nobody's
 * board starts empty after the update.
 */
test("a version 1 database is upgraded and its board rebuilt", async ({ page }) => {
  test.setTimeout(60_000);
  await onboard(page);
  await runSession(page);
  await page.goto("/learn"); // no writes in flight here

  const kept = await page.evaluate(async () => {
    const done = <T,>(r: IDBRequest<T>) =>
      new Promise<T>((ok, no) => {
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
    const old: Record<string, unknown[]> = {};
    const now = await done(indexedDB.open("typing-trainer"));
    for (const s of ["sessions", "blocks", "observations", "srs", "kv"]) {
      old[s] = await done(now.transaction(s).objectStore(s).getAll());
    }
    old["kv"] = (old["kv"] as Array<{ key: string }>).filter((r) => !/^(keyStats|keyLevels|lessons):/.test(r.key));
    return old;
  });

  // Same rows, in the schema the previous release created (Dexie v1 = 10).
  await page.goto("/icon.svg");
  await page.evaluate(
    (rows) =>
      new Promise<void>((resolve, reject) => {
        const del = indexedDB.deleteDatabase("typing-trainer");
        del.onerror = () => reject(del.error);
        del.onsuccess = () => {
          const open = indexedDB.open("typing-trainer", 10);
          open.onupgradeneeded = () => {
            const d = open.result;
            const s = d.createObjectStore("sessions", { keyPath: "id" });
            s.createIndex("startedAt", "startedAt");
            s.createIndex("synced", "synced");
            const b = d.createObjectStore("blocks", { keyPath: "id" });
            b.createIndex("sessionId", "sessionId");
            b.createIndex("[sessionId+ordinal]", ["sessionId", "ordinal"]);
            d.createObjectStore("observations", { keyPath: "sessionId" }).createIndex("sessionIndex", "sessionIndex");
            const r = d.createObjectStore("srs", { keyPath: "key" });
            r.createIndex("dueAt", "dueAt");
            r.createIndex("state", "state");
            d.createObjectStore("kv", { keyPath: "key" });
          };
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const tx = open.result.transaction(Object.keys(rows), "readwrite");
            for (const [store, list] of Object.entries(rows)) for (const row of list) tx.objectStore(store).put(row);
            tx.oncomplete = () => (open.result.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        };
      }),
    kept,
  );

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/letters? (have|at)/);
  expect(await page.locator('.key[data-level]:not([data-level="0"])').count()).toBeGreaterThan(12);
  await page.goto("/play");
  await expect(page.getByText("Not played yet")).toHaveCount(4);
});
