import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DemoButton, DemoOffNote } from "@/components/landing/demo-button";
import { SampleScaler } from "@/components/landing/sample-scaler";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Recipes that scale" };

const FEATURES = [
  ["01", "Import", "From a link to most recipe sites, or from pasted text. You check each line before it saves."],
  ["02", "Scale", "By a factor, by servings, or to the pan you own. It warns about bake time, pan depth and leavening."],
  ["03", "Convert", "US cups and spoons, or metric with flour and sugar in grams. Eggs stay whole."],
] as const;

// Signed-out visitors land here; proxy.ts sends signed-in ones to /recipes (doc §3.13).
// Static apart from the demo note, which reads the URL inside Suspense.
export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col md:max-w-2xl lg:max-w-6xl">
      <header className="flex h-16 items-center justify-between px-4 lg:px-6">
        <span className="caps-label px-2 text-muted-foreground">Recipes</span>
        <Link href="/login" className="flex min-h-11 items-center px-2 text-[15px] text-signal">
          Sign in
        </Link>
      </header>
      <main className="flex flex-col pb-16 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:items-start lg:gap-x-14 lg:px-2">
        <section className="flex flex-col gap-4 px-4 pt-6 pb-8 lg:col-start-1 lg:row-start-1 lg:pt-16">
          <h1 className="text-[40px] leading-[0.98] tracking-[-0.02em] lg:text-[64px]">Recipes that scale.</h1>
          <p className="max-w-[34ch] text-[17px] leading-snug text-muted-foreground">
            Keep your recipes in one place, then make them for more people, a different pan, or the other units. Try
            it on this cake.
          </p>
          <div className="flex gap-2.5 pt-2 lg:max-w-md">
            <DemoButton />
            <Button asChild size="lg" variant="outline" className="flex-1">
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
          <Suspense>
            <DemoOffNote />
          </Suspense>
          <p className="text-[13px] text-muted-foreground">
            The demo is a shared account with six recipes. Look around; changes aren’t saved.
          </p>
        </section>

        <div className="border-y border-foreground py-6 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-6 lg:mr-4 lg:border lg:bg-card lg:pb-8">
          <SampleScaler />
        </div>

        <section className="px-4 pt-8 lg:col-start-1 lg:row-start-2 lg:pt-4" aria-labelledby="features">
          <h2 id="features" className="text-lg">
            What it does
          </h2>
          <ol className="mt-1.5 flex flex-col border-t border-foreground">
            {FEATURES.map(([no, title, body]) => (
              <li key={no} className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
                <span aria-hidden className="flex h-[26px] items-center justify-center rounded-[4px] border border-foreground font-mono text-xs font-medium">
                  {no}
                </span>
                <p className="text-[15.5px] leading-[1.5]">
                  <span className="font-semibold">{title}.</span> <span className="text-muted-foreground">{body}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>

        <div className="flex gap-2.5 px-4 pt-8 lg:hidden">
          <DemoButton />
          <Button asChild size="lg" variant="outline" className="flex-1">
            <Link href="/signup">Sign up</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
