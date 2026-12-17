import type { Metadata } from "next";
import { Suspense } from "react";
import { PansManager } from "@/components/pans/pans-manager";
import { listMyPans } from "@/db/pans";
import { requireWritableUserId } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Your pans" };

async function Pans() {
  const userId = await requireWritableUserId();
  return <PansManager pans={await listMyPans(getDb(), userId)} />;
}

// Your own pans (doc §8). The presets aren't listed: they can't be changed.
export default function PansPage() {
  return (
    <main className="flex flex-col gap-4 px-4 pt-2 pb-12 lg:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[30px] leading-none tracking-[-0.01em]">Your pans</h1>
        <p className="text-[15px] text-muted-foreground">The standard pans are always there. These are yours, alongside them.</p>
      </div>
      <Suspense fallback={<div role="status" className="h-24 border-t border-foreground"><span className="sr-only">Loading your pans…</span></div>}>
        <Pans />
      </Suspense>
    </main>
  );
}
