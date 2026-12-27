import type { Metadata } from "next";
import { Daily } from "@/components/daily";

export const metadata: Metadata = { title: "Daily passage" };

export default function DailyPage() {
  return <Daily />;
}
