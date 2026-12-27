import type { Metadata } from "next";
import { PlayHub } from "@/components/play-hub";

export const metadata: Metadata = { title: "Play" };

export default function PlayPage() {
  return <PlayHub />;
}
