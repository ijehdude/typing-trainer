import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Downpour } from "@/components/games/downpour";
import { Flawless } from "@/components/games/flawless";
import { Outrun } from "@/components/games/outrun";
import { Reflex } from "@/components/games/reflex";

const GAMES = { outrun: Outrun, downpour: Downpour, flawless: Flawless, reflex: Reflex } as const;
const isGame = (m: string): m is keyof typeof GAMES => Object.hasOwn(GAMES, m);

export function generateStaticParams() {
  return Object.keys(GAMES).map((mode) => ({ mode }));
}

export async function generateMetadata({ params }: PageProps<"/play/[mode]">): Promise<Metadata> {
  const { mode } = await params;
  return { title: mode[0]!.toUpperCase() + mode.slice(1) };
}

export default async function GamePage({ params }: PageProps<"/play/[mode]">) {
  const { mode } = await params;
  if (!isGame(mode)) notFound();
  const Game = GAMES[mode];
  return <Game />;
}
