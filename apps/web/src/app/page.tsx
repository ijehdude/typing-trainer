"use client";

import { Home } from "@/components/home";
import { Landing } from "@/components/landing";
import { Loading } from "@/components/ui";
import { getSettings } from "@/lib/db";
import { useLoad } from "@/lib/use-load";

export default function IndexPage() {
  const [settings] = useLoad(getSettings);
  if (!settings) return <Loading />;
  return settings.onboarded ? <Home settings={settings} /> : <Landing layoutId={settings.layoutId} />;
}
