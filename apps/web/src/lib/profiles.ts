import type { AppSettings } from "./db";

/** What people practise for; decides the mix of real text (PRD §10.4). */
export const PROFILES: ReadonlyArray<{ id: AppSettings["typingProfile"]; name: string }> = [
  { id: "writer", name: "Prose" },
  { id: "office", name: "Email and documents" },
  { id: "student", name: "Coursework" },
  { id: "developer", name: "Code" },
  { id: "data_entry", name: "Numbers and forms" },
  { id: "gamer", name: "Chat" },
  { id: "competitive", name: "Typing tests" },
];
