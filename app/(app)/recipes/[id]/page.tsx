import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecipeSkeleton } from "@/components/skeletons";
import { z } from "zod";
import { RecipeView } from "@/components/recipes/view/recipe-view";
import { listPans } from "@/db/pans";
import { getRecipe } from "@/db/recipes";
import { isDemoUser, requireUserId } from "@/lib/auth";
import { ViewablePhoto } from "@/components/photos/photo-viewer";
import { getDb } from "@/lib/db";
import { photoUrls } from "@/lib/photos/storage";
import { toRenderInput, toRenderLines } from "@/lib/recipes/render-input";

export const metadata: Metadata = { title: "Recipe" };

async function load(params: PageProps<"/recipes/[id]">["params"]) {
  const userId = await requireUserId();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [recipe, pans, demo] = await Promise.all([getRecipe(db, userId, id), listPans(db, userId), isDemoUser(userId)]);
  if (!recipe) notFound(); // also for other people's recipes: RLS hides them
  return { recipe, pans, demo, pan: pans.find((p) => p.id === recipe.draft.panId) ?? null };
}

async function Recipe({ params }: { params: PageProps<"/recipes/[id]">["params"] }) {
  const { recipe, pan, pans, demo } = await load(params);
  const { draft } = recipe;
  const lines = toRenderLines(draft, recipe.catalog);
  const urls = await photoUrls(recipe.photos);
  const photoOf = new Map(draft.photos.map((p) => [p.id, p]));
  const input = toRenderInput(draft, lines, pan);

  return (
    <RecipeView
      draft={draft}
      lines={lines}
      input={input}
      pans={pans}
      recipeId={recipe.id}
      versionCount={recipe.versionCount}
      readOnly={demo}
      credit={recipe.sourceType === "manual" ? null : { url: recipe.sourceUrl, name: recipe.sourceName }}
      photos={urls}
    >
      <div>
        {draft.steps.length > 0 && (
          <section className="px-4 pt-8" aria-labelledby={`method-${recipe.id}`}>
            <h2 id={`method-${recipe.id}`} className="mb-1.5 text-lg">
              Method
            </h2>
            <ol className="flex flex-col border-t border-foreground text-[15.5px] leading-[1.55]">
              {draft.steps.map((s, i) => (
                <li key={i} className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
                  <span aria-hidden className="flex h-[26px] items-center justify-center rounded-[4px] border border-foreground font-mono text-xs font-medium">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col gap-3">
                    <span className="whitespace-pre-line">{s.body}</span>
                    {s.photoId && photoOf.has(s.photoId) && (
                      <ViewablePhoto
                        {...urls[s.photoId]}
                        width={photoOf.get(s.photoId)!.width}
                        height={photoOf.get(s.photoId)!.height}
                        alt={photoOf.get(s.photoId)!.alt ?? `Step ${i + 1}`}
                        sizes="(max-width: 640px) 90vw, 560px"
                        className="max-h-[320px] w-full border border-foreground"
                      />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
        <p className="px-4 pt-6 pb-12 font-mono text-[11px] text-muted-foreground">
          Version {recipe.versionNo} · updated {new Date(recipe.updatedAt).toLocaleDateString("en", { dateStyle: "medium" })}
        </p>
      </div>
    </RecipeView>
  );
}

export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <main>
      <Suspense fallback={<RecipeSkeleton />}>
        <Recipe params={params} />
      </Suspense>
    </main>
  );
}
