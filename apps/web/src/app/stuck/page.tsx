import type { Metadata } from "next";
import { Stuck } from "@/components/stuck-page";

export const metadata: Metadata = { title: "Why am I stuck?" };

export default function StuckPage() {
  return <Stuck />;
}
