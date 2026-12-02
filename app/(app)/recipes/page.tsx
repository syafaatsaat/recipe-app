import type { Metadata } from "next";
import Link from "next/link";
import { Fractions } from "@/components/fractions";
import { Suspense } from "react";
import { NewRecipeMenu } from "@/components/recipes/new-recipe-menu";
import { yieldText } from "@/components/recipes/format";
import { SearchField } from "@/components/recipes/search-field";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/photos/photo";
import { listRecipes } from "@/db/recipes";
import { safeImageUrl } from "@/lib/photos/photos";
import { signPaths } from "@/lib/photos/storage";
import { requireUserId } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Your recipes" };

async function RecipeList({ searchParams }: { searchParams: PageProps<"/recipes">["searchParams"] }) {
  const userId = await requireUserId();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const recipes = await listRecipes(getDb(), userId, q);
  const thumbs = await signPaths(recipes.flatMap((r) => (r.cover?.thumbPath ? [r.cover.thumbPath] : [])));

  if (recipes.length === 0 && !q) return <EmptyState />;
  if (recipes.length === 0) {
    return <p className="py-6 text-[15px] text-muted-foreground">No recipes match “{q}”.</p>;
  }
  return (
    <div>
      <div className="flex items-center gap-2.5 pb-2.5">
        <span aria-hidden className="display-panel flex h-8 items-center rounded-md px-2.5 font-mono text-sm font-semibold text-display-foreground">
          {String(Math.min(recipes.length, 999)).padStart(3, "0")}
        </span>
        <span className="caps-label text-muted-foreground" aria-live="polite">
          {q ? (recipes.length === 1 ? "1 match" : `${recipes.length} matches`) : recipes.length === 1 ? "1 recipe" : `${recipes.length} recipes`}
        </span>
      </div>
      <ul className="flex flex-col border-t border-foreground">
      {recipes.map((r) => (
        <li key={r.id}>
          <Link href={`/recipes/${r.id}`} className="group grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3 border-b border-border py-3 no-underline">
            {r.cover ? (
              <Photo
                src={r.cover.thumbPath ? (thumbs.get(r.cover.thumbPath) ?? null) : safeImageUrl(r.cover.externalUrl)}
                imported={!r.cover.thumbPath}
                className="size-[76px] flex-none border border-foreground"
              />
            ) : (
              <NoPhoto className="size-[76px]" />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[17px] leading-tight font-semibold group-hover:text-signal">{r.title}</span>
              <span className="font-mono text-[11px] leading-[1.4] text-muted-foreground uppercase">
                <Fractions text={[yieldText(r.yieldQty, r.yieldUnit), r.panLabel].filter(Boolean).join(" · ") || " "} />
              </span>
            </div>
          </Link>
        </li>
      ))}
      </ul>
    </div>
  );
}

/** No photo: a dashed frame with a pan plan, instead of a letter or texture (doc §8, L). */
function NoPhoto({ className }: { className?: string }) {
  return (
    <div aria-hidden className={`flex flex-none items-center justify-center border border-dashed border-input ${className ?? ""}`}>
      <svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="var(--muted-foreground)" strokeWidth="1">
        <circle cx="22" cy="20" r="15" />
        <path d="M7 40h30M7 38v4M37 38v4" strokeWidth="0.8" />
      </svg>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 pt-10 text-center">
      <NoPhoto className="size-[120px]" />
      <h2 className="mt-3 text-xl">No recipes yet</h2>
      <p className="max-w-[280px] text-[15px] text-muted-foreground">
        Import one from a link or pasted text, or write your own.
      </p>
      <Button asChild size="lg" className="mt-3 w-full">
        <Link href="/recipes/import">Import a recipe</Link>
      </Button>
      <Button asChild size="lg" variant="outline" className="w-full">
        <Link href="/recipes/new">Write a recipe</Link>
      </Button>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3.5 border-b border-border py-3.5">
          <div className="size-[76px] bg-muted" />
          <div className="h-4 w-40 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export default function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  return (
    <main className="flex flex-col gap-4 px-4 pt-2 pb-12">
      <div className="flex h-11 items-center justify-between">
        <h1 className="text-[30px] leading-none tracking-[-0.01em]">Recipes</h1>
        <NewRecipeMenu />
      </div>
      <Suspense fallback={<div className="recessed h-[46px] rounded-[10px]" />}>
        <SearchField />
      </Suspense>
      <Suspense fallback={<ListSkeleton />}>
        <RecipeList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
