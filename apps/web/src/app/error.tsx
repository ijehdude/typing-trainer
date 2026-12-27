"use client";

import { CapButton, Page } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Page narrow>
      <h1 className="display text-4xl">This page could not load.</h1>
      <p className="mt-4 max-w-prose text-dim">
        Your keyboard and history are stored in this browser. If storage is blocked, for example in a private window,
        nothing can be saved or read. Allow storage for this site, then try again.
      </p>
      <p className="mt-3 text-[0.9375rem] text-dim">The browser reported: {error.message || "no details"}</p>
      <div className="mt-7"><CapButton onClick={retry} autoFocus enter>Try again</CapButton></div>
    </Page>
  );
}
