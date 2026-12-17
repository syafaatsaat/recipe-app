"use client";

// "More" → the Scale recipe sheet (doc §8): Factor / Yield / Pan tabs. Yield and pan
// are mutually exclusive; whichever is applied last wins (doc §5).
import { cn } from "cn";
import { Fractions } from "@/components/fractions";
import { Plus, XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import type { PanOption } from "@/db/pans";
import { resolveFactor, type RenderInput, type ScaleState } from "@/lib/culinary";
import {
  depthApplies, factorText, panOptions, shortPanLabel, parseFactorInput, parseYieldInput, UI_MAX_FACTOR, UI_MIN_FACTOR,
  type PanOptionView,
} from "@/lib/recipes/scale-view";
import type { RecipeDraft } from "@/lib/recipes/schema";
import { addPan } from "@/app/(app)/pans/actions";
import { PanForm } from "@/components/pans/pan-form";
import { emptyPanForm, type SizeUnit } from "@/lib/pans/pan-form";
import { ArrowLeft } from "lucide-react";
import { PanDiagram } from "./pan-diagram";
import { KeyLight, ScaleDial } from "./scale-bar";
import { Segmented } from "./segmented";

/** A bottom sheet on phones, a centred dialog from tablet up (doc §8). Shared with PanFormDialog. */
export const SHEET_CLASS =
  "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] w-full max-w-xl flex-col gap-3.5 overflow-y-auto rounded-t-[18px] bg-background px-4 pt-2 pb-5 text-foreground shadow-[0_-10px_30px_rgb(0_0_0/0.3)] outline-none data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[85dvh] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[18px] md:px-5 md:pt-4 md:shadow-[0_20px_60px_rgb(0_0_0/0.35)] md:data-open:fade-in md:data-open:zoom-in-95 md:data-open:slide-in-from-bottom-4 md:data-closed:fade-out md:data-closed:zoom-out-95 md:data-closed:slide-out-to-bottom-4";

type Tab = "factor" | "yield" | "pan";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  input: RenderInput;
  draft: RecipeDraft;
  pans: PanOption[];
  scale: ScaleState;
  onApply: (next: ScaleState) => void;
  /** adds the dashed "Add a pan" card (doc §8); left out for the demo and the landing sample */
  onPanAdded?: (pan: PanOption) => void;
  /** where the add-a-pan form's size switch starts */
  sizeUnit?: SizeUnit;
}

export function ScaleSheet({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-(--scrim) supports-backdrop-filter:backdrop-blur-none" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={SHEET_CLASS}
        >
          {/* mounted only while open, so each opening starts from the current scale */}
          <SheetBody {...rest} />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

function SheetBody({ input, draft, pans, scale, onApply, onPanAdded, sizeUnit = "in" }: Omit<Props, "open" | "onOpenChange">) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const tabs: { value: Tab; label: string; controls: string }[] = [
    { value: "factor", label: "Factor", controls: `${id}-factor` },
    ...(draft.yieldQty !== null ? [{ value: "yield" as const, label: "Yield", controls: `${id}-yield` }] : []),
    ...(input.pan ? [{ value: "pan" as const, label: "Pan", controls: `${id}-pan` }] : []),
  ];
  const initialTab: Tab =
    scale.mode === "factor" || scale.mode === "yield" || scale.mode === "pan" ? scale.mode : input.pan ? "pan" : draft.yieldQty !== null ? "yield" : "factor";
  const [tab, setTab] = useState<Tab>(tabs.some((t) => t.value === initialTab) ? initialTab : "factor");

  const [factorTextValue, setFactorText] = useState(scale.mode === "factor" ? String(scale.factor) : "");
  const [yieldTextValue, setYieldText] = useState(String(scale.mode === "yield" ? scale.targetQty : (draft.yieldQty ?? "")));
  const [panId, setPanId] = useState(scale.mode === "pan" ? scale.targetPanId : (input.pan?.id ?? ""));
  const [useDepth, setUseDepth] = useState(scale.mode === "pan" && scale.useDepth);
  const [showErrors, setShowErrors] = useState(false);

  const factorParsed = parseFactorInput(factorTextValue);
  const yieldParsed = parseYieldInput(yieldTextValue);
  const yieldResolved = yieldParsed.ok ? resolveFactor(input, { mode: "yield", targetQty: yieldParsed.qty }) : null;
  const yieldError = !yieldParsed.ok
    ? yieldParsed.error
    : yieldResolved && !yieldResolved.ok
      ? "That’s more than 100 times the recipe. Try a smaller number."
      : null;

  const source = input.pan;
  const target = pans.find((p) => p.id === panId) ?? null;
  const showDepth = source !== null && depthApplies(source, target);
  const options = source ? panOptions(source, pans, showDepth && useDepth) : [];

  function apply() {
    if (tab === "factor") {
      if (!factorParsed.ok) return setShowErrors(true);
      return onApply(factorParsed.factor === 1 ? { mode: "none" } : { mode: "factor", factor: factorParsed.factor });
    }
    if (tab === "yield") {
      if (!yieldParsed.ok || yieldError) return setShowErrors(true);
      return onApply(yieldParsed.qty === draft.yieldQty ? { mode: "none" } : { mode: "yield", targetQty: yieldParsed.qty });
    }
    if (!source || panId === source.id) return onApply({ mode: "none" });
    onApply({ mode: "pan", targetPanId: panId, useDepth: showDepth && useDepth });
  }

  const inputBox =
    "h-[52px] w-full rounded-lg border border-input bg-card px-3.5 font-mono text-[18px] font-semibold tracking-normal text-foreground normal-case outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

  // what Apply would do, on the display (doc §8, LScale)
  const chosen = options.find((o) => o.id === panId) ?? null;
  const preview: { factor: number | null; label: string } =
    tab === "factor"
      ? { factor: factorParsed.ok ? factorParsed.factor : null, label: "Factor" }
      : tab === "yield"
        ? {
            factor: yieldResolved?.ok ? yieldResolved.factor : null,
            label: yieldParsed.ok ? `Yield · ${draft.yieldQty} → ${yieldParsed.qty}` : "Yield",
          }
        : {
            factor: chosen ? chosen.factor : null,
            label: !chosen || chosen.isOriginal || !source ? "Pan · base" : `Pan · ${shortPanLabel(pans.find((p) => p.id === source.id)?.label ?? "")} → ${shortPanLabel(chosen.label)}`,
          };

  if (adding && onPanAdded) {
    return (
      <>
        <div aria-hidden className="h-1 w-10 flex-none self-center rounded-full bg-input md:hidden" />
        <div className="-mb-1 grid grid-cols-[1fr_auto_1fr] items-center">
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="-ml-2 flex h-11 items-center gap-1.5 justify-self-start px-2 text-[15px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.8} aria-hidden /> Pans
          </button>
          <DialogPrimitive.Title className="text-lg">Add a pan</DialogPrimitive.Title>
        </div>
        <PanForm
          initial={emptyPanForm(sizeUnit)}
          base={source ? (pans.find((p) => p.id === source.id) ?? null) : null}
          submit={addPan}
          submitLabel="Save and use it"
          onSaved={(pan) => {
            onPanAdded(pan);
            setPanId(pan.id);
            setAdding(false);
          }}
        />
      </>
    );
  }

  return (
    <>
      <div aria-hidden className="h-1 w-10 flex-none self-center rounded-full bg-input md:hidden" />
      <div className="-mb-1 flex items-center justify-between">
        <DialogPrimitive.Title className="text-lg">Scale recipe</DialogPrimitive.Title>
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" size="icon" aria-label="Close" className="-mr-2.5 size-11">
            <XIcon className="size-5" strokeWidth={1.8} />
          </Button>
        </DialogPrimitive.Close>
      </div>

      <div className="display-panel flex-none rounded-[14px] px-3.5 pt-3 pb-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="caps-label text-display-muted">Preview</span>
          <span className="caps-label truncate text-display-muted">{preview.label}</span>
        </div>
        <div className="mt-0.5 font-mono text-[34px] leading-none font-semibold text-display-foreground">
          <Fractions text={preview.factor === null ? "×—" : factorText(preview.factor)} />
        </div>
        {preview.factor !== null && <ScaleDial factor={preview.factor} />}
      </div>

      {tabs.length > 1 && <Segmented role="tablist" label="Scale by" options={tabs} value={tab} onChange={setTab} className="flex-none" />}

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        {tab === "factor" && (
          <div role={tabs.length > 1 ? "tabpanel" : undefined} id={`${id}-factor`} className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
            <label htmlFor={`${id}-f`} className="caps-label">Multiply by</label>
            <input
              id={`${id}-f`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="1.5"
              value={factorTextValue}
              onChange={(e) => setFactorText(e.target.value)}
              aria-invalid={showErrors && !factorParsed.ok}
              aria-describedby={`${id}-f-hint`}
              className={inputBox}
            />
            <span id={`${id}-f-hint`} className={cn("leading-[1.45]", showErrors && !factorParsed.ok && "text-signal")}>
              {showErrors && !factorParsed.ok
                ? factorParsed.error
                : `Between ${UI_MIN_FACTOR} and ${UI_MAX_FACTOR}. Amounts round to kitchen measures.`}
            </span>
          </div>
        )}

        {tab === "yield" && (
          <div role="tabpanel" id={`${id}-yield`} className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
            <label htmlFor={`${id}-y`} className="caps-label">How many {draft.yieldUnit || "servings"}?</label>
            <div className={cn(inputBox, "flex items-center gap-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50", showErrors && yieldError && "border-destructive")}>
              <input
                id={`${id}-y`}
                inputMode="decimal"
                autoComplete="off"
                value={yieldTextValue}
                onChange={(e) => setYieldText(e.target.value)}
                aria-invalid={showErrors && !!yieldError}
                aria-describedby={`${id}-y-hint`}
                className="w-16 min-w-0 bg-transparent outline-none"
              />
              {draft.yieldUnit && <span className="font-sans text-[15px] font-normal tracking-normal">{draft.yieldUnit}</span>}
              {yieldResolved?.ok && (
                <span className="ml-auto text-sm text-signal" aria-label={`Scale factor ${factorText(yieldResolved.factor)}`}>
                  <Fractions text={factorText(yieldResolved.factor)} />
                </span>
              )}
            </div>
            <span id={`${id}-y-hint`} className={cn("leading-[1.45]", showErrors && yieldError && "text-signal")}>
              {showErrors && yieldError ? yieldError : `The recipe makes ${draft.yieldQty}${draft.yieldUnit ? ` ${draft.yieldUnit}` : ""}.`}
            </span>
          </div>
        )}

        {tab === "pan" && source && (
          <div role="tabpanel" id={`${id}-pan`} className="flex flex-col gap-3">
            {/* the Add card shares the grid but isn't one of the radios */}
            <div className="grid grid-cols-2 gap-2">
              <div role="radiogroup" aria-label="Pan" className="contents">
              {options.map((o) => (
                <PanChoice key={o.id} option={o} checked={o.id === panId} onSelect={() => setPanId(o.id)} />
              ))}
              </div>
              {onPanAdded && (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="flex min-h-[150px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Plus className="size-6" strokeWidth={1.4} aria-hidden />
                  <span className="text-sm font-semibold">Add a pan</span>
                  <span className="px-3 text-center text-xs leading-[1.35]">The one you’re holding</span>
                </button>
              )}
            </div>
            {showDepth ? (
              <button
                type="button"
                role="switch"
                aria-checked={useDepth}
                onClick={() => setUseDepth(!useDepth)}
                className="flex min-h-[52px] items-center justify-between gap-3 rounded-lg text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Use pan depths, not only their size
                <span aria-hidden className={cn("relative h-7 w-[46px] flex-none rounded-full shadow-(--recess) transition-colors", useDepth ? "bg-foreground" : "bg-border")}>
                  <span className={cn("absolute top-[3px] size-[22px] rounded-full bg-card shadow-(--key-lift) transition-[left]", useDepth ? "left-[21px]" : "left-[3px]")} />
                </span>
              </button>
            ) : (
              <span className="text-[13px] text-muted-foreground">Compares pan sizes and assumes the same depth.</span>
            )}
          </div>
        )}

        {/* stays in reach when the pan grid scrolls */}
        <div className="sticky -bottom-5 -mx-4 border-t border-foreground bg-background px-4 pt-2.5 pb-5 md:-mx-5 md:px-5">
          <button
            type="submit"
            className="key-pressed relative flex h-[52px] w-full items-center justify-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span aria-hidden className="size-1.5 rounded-full bg-display-foreground shadow-(--glow)" />
            <span className="caps-label indent-[0.14em] text-[13px]">Apply</span>
            {preview.factor !== null && (
              <span className="font-mono text-sm font-semibold text-display-foreground">
                <Fractions text={factorText(preview.factor)} />
              </span>
            )}
          </button>
        </div>
      </form>
    </>
  );
}

function PanChoice({ option: o, checked, onSelect }: { option: PanOptionView; checked: boolean; onSelect: () => void }) {
  const disabled = o.disabledReason !== null;
  const factor = o.isOriginal ? "×1" : o.factor !== null ? factorText(o.factor) : null;
  const meta = o.disabledReason ?? [o.size, o.isOriginal ? "base" : factor].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      aria-label={`${o.label}, ${meta}`}
      onClick={onSelect}
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-lg px-2.5 pt-2 pb-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        disabled
          ? "border border-dashed border-input text-muted-foreground"
          : checked
            ? "border-[1.5px] border-foreground bg-card shadow-[inset_0_2px_4px_rgb(0_0_0/0.18)]"
            : "key",
      )}
    >
      <span className="caps-label self-start text-[10px] text-muted-foreground">{o.isOriginal ? "Base" : "\u00a0"}</span>
      {!disabled && <KeyLight on={checked} />}
      <PanDiagram diagram={o.diagram} muted={disabled} />
      <span className="self-stretch text-center text-sm leading-tight font-semibold">{o.label}</span>
      {disabled ? (
        <span className="text-center text-xs leading-[1.35]">{o.disabledReason}</span>
      ) : (
        <span className="flex w-full justify-between font-mono text-[11px] font-medium text-muted-foreground">
          <span>{o.size && <Fractions text={o.size} />}</span>
          <span className={cn(checked && "text-signal")}>{factor}</span>
        </span>
      )}
    </button>
  );
}
