/** Shared by the server layout and the client store; no imports, no "use client". */
export const PREFS_KEY = "tt-prefs";

/**
 * Runs in <head> before the first paint, so the page never flashes the wrong
 * colourway. Keep in step with `apply` in prefs.ts.
 */
export const PREPAINT = `(function(){try{var p=JSON.parse(localStorage.getItem("${PREFS_KEY}")||"{}"),d=document.documentElement;d.dataset.theme=p.theme||(matchMedia("(prefers-color-scheme: light)").matches?"daylight":"pine");d.dataset.text=p.textSize||"m"}catch(e){}})()`;
