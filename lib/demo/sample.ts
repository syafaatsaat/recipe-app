// The landing page's sample recipe (doc §3.13): the first demo recipe, rendered on the
// client with no account and no database. The catalog rows and pans it needs are copied
// from supabase/seed.sql; sample.test.ts checks they still match. Pure: no I/O.
import type { RenderInput } from "@/lib/culinary";
import type { PanOption } from "@/db/pans";
import { toRenderInput, toRenderLines, type CatalogIngredient, type RenderLine } from "@/lib/recipes/render-input";
import { emptyLine, fahrenheitToC, type RecipeDraft } from "@/lib/recipes/schema";
import { DEMO_RECIPES, type DemoRecipe } from "./recipes";

/** Catalog rows from supabase/seed.sql, with their aliases (for matching only). */
export const SAMPLE_CATALOG: readonly (CatalogIngredient & { aliases: readonly string[] })[] = [
  { id: "sample-flour", name: "all-purpose flour", aliases: ["ap flour", "plain flour", "flour"], mine: false, densityGPerMl: 0.5072, eachG: null, defaultScalingRule: "linear", preferMassInMetric: true, isEgg: false },
  { id: "sample-brown-sugar", name: "brown sugar", aliases: ["light brown sugar", "dark brown sugar"], mine: false, densityGPerMl: 0.9003, eachG: null, defaultScalingRule: "linear", preferMassInMetric: true, isEgg: false },
  { id: "sample-butter", name: "unsalted butter", aliases: ["butter"], mine: false, densityGPerMl: 0.9552, eachG: null, defaultScalingRule: "linear", preferMassInMetric: true, isEgg: false },
  { id: "sample-egg", name: "egg", aliases: ["eggs", "large egg", "large eggs"], mine: false, densityGPerMl: null, eachG: 50, defaultScalingRule: "count_round", preferMassInMetric: true, isEgg: true },
  { id: "sample-milk", name: "milk", aliases: ["whole milk"], mine: false, densityGPerMl: 1.031, eachG: null, defaultScalingRule: "linear", preferMassInMetric: false, isEgg: false },
  { id: "sample-baking-powder", name: "baking powder", aliases: [], mine: false, densityGPerMl: 0.8115, eachG: null, defaultScalingRule: "leavening", preferMassInMetric: true, isEgg: false },
  { id: "sample-salt", name: "salt", aliases: [], mine: false, densityGPerMl: null, eachG: null, defaultScalingRule: "linear", preferMassInMetric: true, isEgg: false },
];

/** The preset pans from supabase/seed.sql, for the scale sheet. */
export const SAMPLE_PANS: readonly PanOption[] = [
  { id: "sample-pan-8-round", label: "8 in round", mine: false, shape: "round", diameterCm: 20.32, widthCm: null, lengthCm: null, depthCm: 5.08, volumeMl: null, cupCount: null },
  { id: "sample-pan-9-round", label: "9 in round", mine: false, shape: "round", diameterCm: 22.86, widthCm: null, lengthCm: null, depthCm: 5.08, volumeMl: null, cupCount: null },
  { id: "sample-pan-8-square", label: "8×8 in square", mine: false, shape: "square", diameterCm: null, widthCm: 20.32, lengthCm: 20.32, depthCm: 5.08, volumeMl: null, cupCount: null },
  { id: "sample-pan-9x13", label: "9×13 in rectangle", mine: false, shape: "rectangle", diameterCm: null, widthCm: 22.86, lengthCm: 33.02, depthCm: 5.08, volumeMl: null, cupCount: null },
  { id: "sample-pan-loaf", label: "9×5 in loaf", mine: false, shape: "loaf", diameterCm: null, widthCm: 12.7, lengthCm: 22.86, depthCm: 7.62, volumeMl: null, cupCount: null },
  { id: "sample-pan-half-sheet", label: "Half sheet (18×13 in)", mine: false, shape: "sheet", diameterCm: null, widthCm: 33.02, lengthCm: 45.72, depthCm: 2.54, volumeMl: null, cupCount: null },
  { id: "sample-pan-bundt", label: "10-cup bundt", mine: false, shape: "bundt", diameterCm: null, widthCm: null, lengthCm: null, depthCm: null, volumeMl: 2366, cupCount: null },
  { id: "sample-pan-muffin", label: "12-cup muffin tin", mine: false, shape: "muffin", diameterCm: null, widthCm: null, lengthCm: null, depthCm: null, volumeMl: null, cupCount: 12 },
];

/** By name or alias, like db/ingredients matchIngredient. */
export function matchSample(name: string): CatalogIngredient | null {
  const q = name.trim().toLowerCase();
  const hit = SAMPLE_CATALOG.find((c) => c.name === q || c.aliases.includes(q));
  if (!hit) return null;
  return { id: hit.id, name: hit.name, mine: hit.mine, densityGPerMl: hit.densityGPerMl, eachG: hit.eachG, defaultScalingRule: hit.defaultScalingRule, preferMassInMetric: hit.preferMassInMetric, isEgg: hit.isEgg };
}

export interface Sample {
  draft: RecipeDraft;
  lines: RenderLine[];
  input: RenderInput;
}

export function buildSample(r: DemoRecipe = DEMO_RECIPES[0]): Sample {
  const pan = r.pan ? (SAMPLE_PANS.find((p) => p.label === r.pan) ?? null) : null;
  const catalog: Record<string, CatalogIngredient> = {};
  const draft: RecipeDraft = {
    title: r.title,
    description: r.description,
    yieldQty: r.yieldQty,
    yieldUnit: r.yieldUnit,
    panId: pan?.id ?? null,
    prepMin: r.prepMin,
    cookMin: r.cookMin,
    ovenTempC: r.ovenF === null ? null : fahrenheitToC(r.ovenF),
    ovenUnit: r.ovenF === null ? null : "F",
    sections: r.sections.map((s) => ({
      title: s.title,
      ingredients: s.lines.map((l) => {
        const c = matchSample(l.name);
        if (c) catalog[c.id] = c;
        return {
          ...emptyLine(),
          quantity: l.quantity ?? null,
          unitCode: l.unit ?? null,
          name: l.name,
          preparation: l.preparation ?? null,
          note: l.note ?? null,
          isOptional: l.optional ?? false,
          // the sample's ids aren't uuids: it never goes through the draft schema
          ingredientId: c?.id ?? null,
        };
      }),
    })),
    steps: r.steps.map((body) => ({ body, photoId: null })),
    photos: [],
    coverPhotoId: null,
  };
  const lines = toRenderLines(draft, catalog);
  return { draft, lines, input: toRenderInput(draft, lines, pan) };
}
