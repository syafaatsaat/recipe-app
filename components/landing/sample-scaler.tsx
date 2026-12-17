"use client";

// The landing page's working sample (doc §3.13): the recipe page's display, dial, keys,
// unit switch and scale sheet on a static recipe, without an account. Unlike RecipeView
// its state stays in the component: the landing URL isn't a recipe link.
import { useId, useMemo, useState } from "react";
import { cn } from "cn";
import { Fractions } from "@/components/fractions";
import { minutesText } from "@/components/recipes/format";
import { IngredientLine, SPEC_COLUMNS } from "@/components/recipes/view/ingredient-line";
import { ScaleBar } from "@/components/recipes/view/scale-bar";
import { ScaleSheet } from "@/components/recipes/view/scale-sheet";
import { Segmented } from "@/components/recipes/view/segmented";
import { WarningList } from "@/components/recipes/view/warning-list";
import { render, sourceSystem, type ScaleState, type UnitSystem } from "@/lib/culinary";
import { SAMPLE_PANS, buildSample } from "@/lib/demo/sample";
import {
  activeChip, chipScale, factorText, isScaledView, moreLabel, ovenText, scaledYieldText, shortPanLabel, warningNotes,
} from "@/lib/recipes/scale-view";

const UNIT_OPTIONS = [
  { value: "us", label: "US" },
  { value: "metric", label: "Metric" },
] as const;

const PANS = [...SAMPLE_PANS];

export function SampleScaler() {
  const { draft, lines, input } = useMemo(() => buildSample(), []);
  const source = sourceSystem(input);
  const [scale, setScale] = useState<ScaleState>({ mode: "none" });
  const [units, setUnits] = useState<UnitSystem>(source);
  const [sheetOpen, setSheetOpen] = useState(false);
  const headingId = useId();

  const rendered = render(input, scale, units, { pans: PANS });
  const shown = rendered.ok ? rendered : render(input, { mode: "none" }, source);
  const amounts = shown.ok ? shown.ingredients : [];
  const sourcePan = input.pan ? (PANS.find((p) => p.id === input.pan!.id) ?? null) : null;
  const targetPan = rendered.ok && scale.mode === "pan" ? (PANS.find((p) => p.id === scale.targetPanId) ?? null) : null;
  const notes = warningNotes(rendered, input, { source: input.pan, target: targetPan });
  const effective: ScaleState = rendered.ok ? scale : { mode: "none" };
  const factor = shown.ok ? shown.factor : 1;
  const modeLabel =
    effective.mode === "pan" && sourcePan && targetPan
      ? `Pan · ${shortPanLabel(sourcePan.label)} → ${shortPanLabel(targetPan.label)}`
      : { none: "Base", factor: "Factor", yield: "Yield", pan: "Pan" }[effective.mode];
  const yieldText = scaledYieldText(draft.yieldQty, draft.yieldUnit, factor, effective.mode);
  const panLabel = (targetPan ?? sourcePan)?.label;
  const times = [
    draft.prepMin !== null && `Prep ${minutesText(draft.prepMin)}`,
    draft.cookMin !== null && `Cook ${minutesText(draft.cookMin)}`,
    draft.ovenTempC !== null && `Oven ${ovenText(draft.ovenTempC, units, draft.ovenUnit)}`,
  ].filter(Boolean);

  return (
    <article className="flex flex-col" aria-label={`Sample recipe: ${draft.title}`}>
      <div className="px-4">
        <p className="caps-label text-muted-foreground">Sample recipe</p>
        <h2 className="pt-1.5 text-[26px] leading-[1.05]">{draft.title}</h2>
      </div>
      <div className="flex flex-col gap-1 px-4 pt-2.5 text-sm text-muted-foreground">
        <p>
          {yieldText && (
            <>
              Makes <span className="pl-2 font-mono text-foreground"><Fractions text={yieldText} /></span>
            </>
          )}
          {yieldText && panLabel && " · "}
          {panLabel}
        </p>
        {times.length > 0 && <p className="font-mono text-[13px]">{times.join(" · ")}</p>}
      </div>

      <ScaleBar
        active={activeChip(effective)}
        factor={factorText(factor)}
        factorValue={factor}
        modeLabel={modeLabel}
        moreLabel={moreLabel(effective, PANS)}
        onChip={(f) => setScale(chipScale(f))}
        onMore={() => setSheetOpen(true)}
      >
        <div className="flex items-center justify-between">
          <Segmented label="Units" options={UNIT_OPTIONS} value={units} onChange={setUnits} />
          {isScaledView(scale, units, source) && (
            <button
              type="button"
              onClick={() => {
                setScale({ mode: "none" });
                setUnits(source);
              }}
              aria-label="Reset to original"
              className="caps-label h-11 px-1 text-xs text-signal hover:text-foreground"
            >
              Reset ↺
            </button>
          )}
        </div>
      </ScaleBar>
      <WarningList notes={notes} />

      <section className="px-4 pt-7" aria-labelledby={headingId}>
        <h3 id={headingId} className="text-lg">
          Ingredients
        </h3>
        <div aria-hidden className={cn(SPEC_COLUMNS, "caps-label border-b border-foreground pt-3 pb-1.5 text-muted-foreground")}>
          <span>Qty</span>
          <span>Ingredient</span>
          <span className="text-right">Base</span>
        </div>
        {draft.sections.map((s, si) => (
          <div key={si}>
            {s.title && <h4 className="caps-label pt-3.5 pb-1 text-foreground">{s.title}</h4>}
            <ul>
              {lines.map((l, i) => (l.sectionIndex !== si ? null : <IngredientLine key={l.id} line={l} amount={amounts[i]} />))}
            </ul>
          </div>
        ))}
      </section>

      <ScaleSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        input={input}
        draft={draft}
        pans={PANS}
        scale={effective}
        onApply={(next) => {
          setScale(next);
          setSheetOpen(false);
        }}
      />
    </article>
  );
}
