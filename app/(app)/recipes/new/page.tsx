import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton } from "@/components/skeletons";
import { RecipeEditor } from "@/components/recipes/editor/recipe-editor";
import { listPans } from "@/db/pans";
import { requireWritableUserId } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { newLine, toEditorState } from "@/lib/recipes/editor-state";
import { emptyDraft } from "@/lib/recipes/schema";

export const metadata: Metadata = { title: "New recipe" };

async function Editor() {
  const userId = await requireWritableUserId();
  const pans = await listPans(getDb(), userId);
  const initial = toEditorState(emptyDraft(), {});
  initial.sections[0].lines = [newLine(), newLine(), newLine()];
  initial.steps = [{ key: "t-first", body: "", photoId: null }];
  return <RecipeEditor recipeId={null} versionNo={0} initial={initial} pans={pans} userId={userId} />;
}

export default function NewRecipePage() {
  return (
    <main className="flex flex-1 flex-col lg:mx-auto lg:w-full lg:max-w-2xl">
      <Suspense fallback={<EditorSkeleton />}>
        <Editor />
      </Suspense>
    </main>
  );
}
