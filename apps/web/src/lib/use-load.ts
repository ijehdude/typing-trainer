"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Load from IndexedDB after mount. Returns null until ready. A failure is
 * thrown into the nearest error boundary: a browser that blocks storage
 * should say so, not spin forever.
 */
export function useLoad<T>(load: () => Promise<T>, key = ""): [T | null, () => void] {
  const [version, setVersion] = useState(0);
  const id = `${key}#${version}`;
  const [state, setState] = useState<{ id: string; value: T } | null>(null);
  useEffect(() => {
    let live = true;
    load().then(
      (value) => {
        if (live) setState({ id, value });
      },
      (err: unknown) => {
        if (live) setState(() => { throw err; });
      },
    );
    return () => {
      live = false;
    };
    // `load` is expected to depend on nothing but `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Never hand back the previous load's value while a new one is on its way.
  return [state?.id === id ? state.value : null, reload];
}
