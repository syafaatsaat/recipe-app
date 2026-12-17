"use client";

// The scaled recipe: reads scale + units from the URL (doc §3.5) and renders on the
// client, so a chip tap is instant. URL changes use history.replaceState, which Next
// syncs with useSearchParams: no server round-trip, and Back still leaves the recipe.
import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { cn } from "cn";
import { Fractions } from "@/components/fractions";
import { minutesText } from "@/components/recipes/format";
import { RecipeMenu } from "@/components/recipes/recipe-menu";
import { parseScaleParams, render, sourceSystem, toScaleParams, type RenderInput, type ScaleState, type UnitSystem } from "@/lib/culinary";
import { ViewablePhoto } from "@/components/photos/photo-viewer";
import type { PhotoUrls } from "@/lib/recipes/editor-state";
import type { PanOption } from "@/db/pans";
import type { RenderLine } from "@/lib/recipes/render-input";
import {
  activeChip, chipScale, factorText, isScaledView, moreLabel, ovenText, scaledYieldText, shortPanLabel, timesNote, warningNotes,
} from "@/lib/recipes/scale-view";
import type { RecipeDraft } from "@/lib/recipes/schema";
import { IngredientLine, SPEC_COLUMNS } from "./ingredient-line";
import { Method } from "./method";
import { ScaleBar } from "./scale-bar";
import { ScaleSheet } from "./scale-sheet";
import { Segmented } from "./segmented";
import { WarningList } from "./warning-list";

const sourceHost = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const UNIT_OPTIONS = [
  { value: "us", label: "US" },
  { value: "metric", label: "Metric" },
] as const;

export function RecipeView({
  draft,
  lines,
  input,
  pans: serverPans,
  recipeId,
  versionCount,
  readOnly = false,
  credit = null,
  photos = {},
  children,
}: {
  draft: RecipeDraft;
  lines: RenderLine[];
  input: RenderInput;
  pans: PanOption[];
  recipeId: string;
  versionCount: number;
  /** the read-only demo (doc §3.13): no Edit or Delete */
  readOnly?: boolean;
  /** where an imported recipe came from, for the credit line */
  credit?: { url: string | null; name: string | null } | null;
  /** signed or linked URLs of the draft's photos, by id (doc §3.12) */
  photos?: PhotoUrls;
  /** the footer (server-rendered) */
  children: React.ReactNode;
}) {
  const params = useSearchParams();
  // pans added from the scale sheet join the list straight away (doc §8, Your own pans)
  const [addedPans, setAddedPans] = useState<PanOption[]>([]);
  const pans = [...serverPans, ...addedPans.filter((a) => !serverPans.some((p) => p.id === a.id))];
  const cover = draft.coverPhotoId ? (draft.photos.find((p) => p.id === draft.coverPhotoId) ?? null) : null;
  const source = sourceSystem(input);
  const parsed = parseScaleParams(params);
  const scale = parsed.scale;
  const units = parsed.units ?? source;
  const [sheetOpen, setSheetOpen] = useState(false);
  const headingId = useId();

  const rendered = render(input, scale, units, { pans });
  // an impossible scale (e.g. a stale pan link) shows the recipe as written, with a note
  const shown = rendered.ok ? rendered : render(input, { mode: "none" }, source);
  const amounts = shown.ok ? shown.ingredients : [];
  const sourcePan = input.pan ? (pans.find((p) => p.id === input.pan!.id) ?? null) : null;
  const targetPan = rendered.ok && scale.mode === "pan" ? (pans.find((p) => p.id === scale.targetPanId) ?? null) : null;
  const notes = warningNotes(rendered, input, { source: input.pan, target: targetPan });
  const effective: ScaleState = rendered.ok ? scale : { mode: "none" };

  function setView(next: ScaleState, nextUnits: UnitSystem) {
    // the source system is the default, so it stays out of the URL
    const p = toScaleParams(next, nextUnits === source ? null : nextUnits);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }

  const factor = shown.ok ? shown.factor : 1;
  const modeLabel =
    effective.mode === "pan" && sourcePan && targetPan
      ? `Pan · ${shortPanLabel(sourcePan.label)} → ${shortPanLabel(targetPan.label)}`
      : { none: "Base", factor: "Factor", yield: "Yield", pan: "Pan" }[effective.mode];

  const yieldText = scaledYieldText(draft.yieldQty, draft.yieldUnit, shown.ok ? shown.factor : 1, effective.mode);
  const panLabel = (targetPan ?? sourcePan)?.label;
  const times = [
    draft.prepMin !== null && `Prep ${minutesText(draft.prepMin)}`,
    draft.cookMin !== null && `Cook ${minutesText(draft.cookMin)}`,
    draft.ovenTempC !== null && `Oven ${ovenText(draft.ovenTempC, units, draft.ovenUnit)}`,
  ].filter(Boolean);

  return (
    // phones and tablets: one column. Desktop: the instrument stays in view on the left (doc §8)
    <article className="flex flex-col lg:grid lg:grid-cols-[416px_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:px-2">
      <div className="flex flex-col lg:sticky lg:top-2 lg:max-h-[calc(100dvh-1rem)] lg:overflow-y-auto lg:pb-6">
      {cover && (
        <div className="px-4 pt-2 pb-4">
          <ViewablePhoto
            {...photos[cover.id]}
            width={cover.width}
            height={cover.height}
            alt={cover.alt ?? draft.title}
            eager
            className="h-[220px] w-full border border-foreground md:h-[300px] lg:h-[220px]"
          />
        </div>
      )}
      <div className="flex items-start justify-between gap-2 px-4">
        <h1 className="pt-2 text-[28px] leading-[1.05]">{draft.title}</h1>
        <RecipeMenu id={recipeId} title={draft.title} versionCount={versionCount} readOnly={readOnly} />
      </div>
      <div className="flex flex-col gap-1 px-4 pt-2.5 text-sm text-muted-foreground">
        {(yieldText || panLabel) && (
          <p>
            {yieldText && (
              <>
                Makes <span className="font-mono text-foreground pl-2"><Fractions text={yieldText} /></span>
              </>
            )}
            {yieldText && panLabel && " · "}
            {panLabel}
          </p>
        )}
        {times.length > 0 && <p className="font-mono text-[13px]">{times.join(" · ")}</p>}
        {credit?.url && (
          <p className="text-[13px]">
            <a href={credit.url} target="_blank" rel="noopener noreferrer nofollow" className="text-muted-foreground">
              From {credit.name ?? sourceHost(credit.url)} ↗
            </a>
          </p>
        )}
        {draft.description && <p className="pt-2 text-[15px] leading-relaxed text-foreground">{draft.description}</p>}
      </div>

      <ScaleBar
        active={activeChip(effective)}
        factor={factorText(factor)}
        factorValue={factor}
        modeLabel={modeLabel}
        moreLabel={moreLabel(effective, pans)}
        onChip={(f) => setView(chipScale(f), units)}
        onMore={() => setSheetOpen(true)}
      >
        <div className="flex items-center justify-between">
          <Segmented label="Units" options={UNIT_OPTIONS} value={units} onChange={(u) => setView(scale, u)} />
          {isScaledView(scale, units, source) && (
            <button
              type="button"
              onClick={() => setView({ mode: "none" }, source)}
              aria-label="Reset to original"
              className="caps-label h-11 px-1 text-xs text-signal hover:text-foreground"
            >
              Reset ↺
            </button>
          )}
        </div>
      </ScaleBar>
      <WarningList notes={notes} />
      </div>

      <div className="flex flex-col">
      <section className="px-4 pt-7 lg:pt-2" aria-labelledby={headingId}>
        <h2 id={headingId} className="text-lg">
          Ingredients
        </h2>
        {lines.length > 0 && (
          <div aria-hidden className={cn(SPEC_COLUMNS, "caps-label border-b border-foreground pt-3 pb-1.5 text-muted-foreground")}>
            <span>Qty</span>
            <span>Ingredient</span>
            <span className="text-right">Base</span>
          </div>
        )}
        {draft.sections.map((s, si) => (
          <div key={si}>
            {s.title && <h3 className="caps-label pt-3.5 pb-1 text-foreground">{s.title}</h3>}
            <ul>
              {lines.map((l, i) => (l.sectionIndex !== si ? null : <IngredientLine key={l.id} line={l} amount={amounts[i]} />))}
            </ul>
          </div>
        ))}
        {lines.length === 0 && <p className="py-3 text-[15px] text-muted-foreground">No ingredients yet.</p>}
      </section>

      <Method
        steps={draft.steps}
        segments={shown.ok ? shown.steps : []}
        photos={draft.photos}
        urls={photos}
        pan={targetPan ? { label: targetPan.label, preset: !targetPan.mine } : null}
        note={timesNote(factor, draft.steps.map((s) => s.body))}
      />
      {children}
      </div>

      <ScaleSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        input={input}
        draft={draft}
        pans={pans}
        scale={effective}
        onApply={(next) => {
          setView(next, units);
          setSheetOpen(false);
        }}
        onPanAdded={readOnly ? undefined : (pan) => setAddedPans((old) => [...old, pan])}
        sizeUnit={units === "metric" ? "cm" : "in"}
      />
    </article>
  );
}
