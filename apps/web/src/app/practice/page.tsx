import type { Metadata } from "next";
import { Suspense } from "react";
import { Practice } from "@/components/practice";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Key practice" };

export default function PracticePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Practice />
    </Suspense>
  );
}
