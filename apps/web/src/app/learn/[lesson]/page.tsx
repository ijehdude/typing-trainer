import type { Metadata } from "next";
import { LessonFlow } from "@/components/lesson-flow";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: PageProps<"/learn/[lesson]">) {
  const { lesson } = await params;
  return <LessonFlow key={lesson} id={lesson} />;
}
