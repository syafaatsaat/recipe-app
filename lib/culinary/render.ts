// render(recipe, scale, units): the only entry point the UI needs. Pure: never mutates its input.
// Pipeline and rules: docs/design.md §5.
import { amountFor, asEntered } from "./amount";
import type { BakeHint, Warning } from "./pans";
import { isLeaveningExtreme, resolveFactor, type ScaleError } from "./scale";
import type { Pan, RenderInput, ScaleState } from "./schemas";
import { renderStep, type StepSegment } from "./steps";
import { UNITS, type UnitSystem } from "./units";

export { asEntered };

export interface RenderedIngredient {
  id: string;
  name: string;
  preparation: string | null;
  /** "⅓ cup + 2 tsp", "2–3", null when there is no quantity ("salt, to taste") */
  amount: string | null;
  /** true for eggs with a beaten remainder: amount already reads "2 eggs + 2 tbsp beaten egg" */
  amountIncludesName: boolean;
  /** the quantity as entered, set only when `amount` differs from it (the muted "orig." label) */
  original: string | null;
  leaveningWarning: boolean;
}

export type RenderedRecipe =
  | {
      ok: true;
      factor: number;
      units: UnitSystem;
      warnings: Warning[];
      bakeHint?: BakeHint;
      ingredients: RenderedIngredient[];
      /** rule 15: each of `recipe.steps` as segments; [] when the recipe has none */
      steps: StepSegment[][];
    }
  | { ok: false; error: ScaleError };

/** Rule 9: the majority system of the entered units. Ties and unit-less recipes count as US. */
export function sourceSystem(recipe: RenderInput): UnitSystem {
  let us = 0;
  let metric = 0;
  for (const i of recipe.ingredients) {
    if (i.unitCode === null) continue;
    if (UNITS[i.unitCode].system === "metric") metric++;
    else us++;
  }
  return metric > us ? "metric" : "us";
}

export function render(
  recipe: RenderInput,
  scale: ScaleState,
  units: UnitSystem,
  options: { pans?: readonly Pan[] } = {},
): RenderedRecipe {
  const r = resolveFactor(recipe, scale, options.pans);
  if (!r.ok) return r;
  const original = r.factor === 1 && units === sourceSystem(recipe);

  const ingredients = recipe.ingredients.map((ing): RenderedIngredient => {
    const entered = asEntered(ing);
    const out = original ? { text: entered, includesName: false } : amountFor(ing, r.factor, units);
    return {
      id: ing.id,
      name: ing.name,
      preparation: ing.preparation,
      amount: out.text,
      amountIncludesName: out.includesName,
      original: out.text !== entered ? entered : null,
      leaveningWarning: ing.rule === "leavening" && isLeaveningExtreme(r.factor),
    };
  });

  return {
    ok: true,
    factor: r.factor,
    units,
    warnings: r.warnings,
    ...(r.bakeHint && { bakeHint: r.bakeHint }),
    ingredients,
    steps: (recipe.steps ?? []).map((text) =>
      renderStep(text, {
        recipe,
        factor: r.factor,
        units,
        original,
        panMode: scale.mode === "pan" && recipe.pan !== null && scale.targetPanId !== recipe.pan.id,
      }),
    ),
  };
}

