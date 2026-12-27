import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionFlow } from "@/components/session-flow";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Today's session" };

export default function SessionPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SessionFlow />
    </Suspense>
  );
}
