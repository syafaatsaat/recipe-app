"use client";

// The "Add a pan" form (doc §8, "Your own pans"; canvas LPanAdd). Used inside the scale
// sheet, and in PanFormDialog from the editor and the Your pans page.
import { cn } from "cn";
import { useId, useState, useTransition } from "react";
import type { PanResult } from "@/app/(app)/pans/actions";
import { Fractions } from "@/components/fractions";
import { KeyLight } from "@/components/recipes/view/scale-bar";
import { Segmented } from "@/components/recipes/view/segmented";
import type { PanOption } from "@/db/pans";
import { panArea, panFactor, type Pan } from "@/lib/culinary";
import {
  parsePanForm, suggestedPanName, type PanFormField, type PanFormValues, type PanKind, type SizeUnit,
} from "@/lib/pans/pan-form";
import { factorText, shortPanLabel } from "@/lib/recipes/scale-view";

const KINDS: { value: PanKind; label: string }[] = [
  { value: "round", label: "Round" },
  { value: "rect", label: "Square or rectangle" },
  { value: "ring", label: "Bundt or tube" },
  { value: "muffin", label: "Muffin tin" },
];
const UNITS = [
  { value: "in", label: "In" },
  { value: "cm", label: "Cm" },
] as const;
const CM2_PER_IN2 = 6.4516;

type SizeField = Exclude<PanFormField, "name">;

function fieldsFor(kind: PanKind, unit: SizeUnit): { field: SizeField; label: string; unit: string }[] {
  const depth = { field: "depth" as const, label: "Depth (optional)", unit };
  if (kind === "round") return [{ field: "across", label: "Across", unit }, depth];
  if (kind === "rect") return [{ field: "width", label: "Width", unit }, { field: "length", label: "Length", unit }, depth];
  if (kind === "ring") return [{ field: "holds", label: "Holds", unit: unit === "in" ? "cups" : "L" }];
  return [{ field: "count", label: "Cups", unit: "" }];
}

export function PanForm({
  initial,
  base,
  submit,
  onSaved,
  submitLabel,
}: {
  initial: PanFormValues;
  /** the recipe's pan, to show the new pan's factor against it (scale sheet only) */
  base?: (Pan & { label: string }) | null;
  submit: (values: PanFormValues) => Promise<PanResult>;
  onSaved: (pan: PanOption) => void;
  submitLabel: string;
}) {
  const id = useId();
  const [v, setV] = useState<PanFormValues>(initial);
  // the suggested name follows the sizes until someone types their own
  const [nameTouched, setNameTouched] = useState(initial.name !== "");
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Partial<Record<PanFormField, string>>>({});
  const [pending, startTransition] = useTransition();

  const set = (patch: Partial<PanFormValues>) => {
    setV((old) => ({ ...old, ...patch }));
    setServerErrors({});
    setServerError(null);
  };
  const suggested = suggestedPanName(v) ?? "";
  const values: PanFormValues = { ...v, name: nameTouched ? v.name : "" };
  const parsed = parsePanForm(values);
  const errors: Partial<Record<PanFormField, string>> = { ...(showErrors && !parsed.ok ? parsed.errors : {}), ...serverErrors };

  // the plan display: what this pan is, and against the recipe's pan
  const candidate: Pan | null = parsed.ok ? { id: "00000000-0000-4000-8000-000000000000", ...parsed.pan } : null;
  const area = candidate ? panArea(candidate) : null;
  const sizeText =
    !candidate ? "—"
    : area !== null ? `${Math.round((v.unit === "in" ? area / CM2_PER_IN2 : area) * 10) / 10} ${v.unit}²`
    : candidate.cupCount !== null ? `${candidate.cupCount} cups`
    : `${v.holds} ${v.unit === "in" ? "cups" : "L"}`;
  const vs = base && candidate ? panFactor(base, candidate, false) : null;

  function save() {
    if (!parsed.ok) return setShowErrors(true);
    startTransition(async () => {
      const r = await submit(values);
      if (r.ok) return onSaved(r.pan);
      setServerError(r.error);
      setServerErrors(r.errors ?? {});
      setShowErrors(true);
    });
  }

  const box =
    "flex h-12 items-center gap-1.5 rounded-lg border border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50";
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div role="radiogroup" aria-label="Kind of pan" className="grid grid-cols-4 gap-1.5">
        {KINDS.map((k) => {
          const on = v.kind === k.value;
          return (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ kind: k.value })}
              className={cn(
                "relative flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                on ? "border-[1.5px] border-foreground bg-card shadow-[inset_0_2px_4px_rgb(0_0_0/0.18)]" : "key",
              )}
            >
              <KeyLight on={on} />
              <KindIcon kind={k.value} />
              <span className="text-center text-xs leading-[1.15] font-semibold">{k.label}</span>
            </button>
          );
        })}
      </div>

      <div className="display-panel flex items-center gap-3 rounded-[14px] px-3.5 py-3">
        <PlanDrawing kind={v.kind} pan={candidate} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="caps-label text-display-muted">
            {base ? `vs ${shortPanLabel(base.label)}` : "Plan"}
          </span>
          <span className="font-mono text-[15px] font-semibold text-[#ECEAE4]">
            <Fractions text={sizeText} />
          </span>
          {base && (
            <span className="font-mono text-[22px] leading-none font-semibold text-display-foreground">
              {vs?.ok ? <Fractions text={factorText(vs.factor)} /> : "—"}
            </span>
          )}
        </div>
      </div>

      {v.kind !== "muffin" && (
        <div className="flex items-center justify-between">
          <span className="caps-label text-muted-foreground" id={`${id}-unit`}>
            Sizes in
          </span>
          <Segmented label="Sizes in" options={UNITS} value={v.unit} onChange={(unit) => set({ unit })} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {fieldsFor(v.kind, v.unit).map((f) => (
          <div key={f.field} className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-${f.field}`} className="caps-label text-muted-foreground">
              {f.label}
            </label>
            <div className={cn(box, errors[f.field] && "border-destructive")}>
              <input
                id={`${id}-${f.field}`}
                inputMode="decimal"
                autoComplete="off"
                value={v[f.field]}
                onChange={(e) => set({ [f.field]: e.target.value })}
                aria-invalid={!!errors[f.field]}
                aria-describedby={errors[f.field] ? `${id}-${f.field}-err` : undefined}
                className="min-w-0 flex-1 bg-transparent font-mono text-[17px] font-semibold outline-none"
              />
              {f.unit && <span className="font-mono text-[13px] text-muted-foreground">{f.unit}</span>}
            </div>
            {errors[f.field] && (
              <span id={`${id}-${f.field}-err`} className="text-[13px] leading-[1.4] text-signal">
                {errors[f.field]}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-name`} className="caps-label text-muted-foreground">
          Name
        </label>
        <input
          id={`${id}-name`}
          autoComplete="off"
          value={nameTouched ? v.name : suggested}
          onChange={(e) => {
            setNameTouched(true);
            set({ name: e.target.value });
          }}
          aria-invalid={!!errors.name}
          aria-describedby={`${id}-name-hint`}
          className="h-12 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />
        <span id={`${id}-name-hint`} className={cn("text-[13px] leading-[1.4]", errors.name ? "text-signal" : "text-muted-foreground")}>
          {errors.name ?? "Filled in from the sizes. Change it if you call it something else."}
        </span>
      </div>

      {serverError && (
        <p role="alert" className="text-[14px] text-signal">
          {serverError}
        </p>
      )}

      <div className="sticky -bottom-5 -mx-4 border-t border-foreground bg-background px-4 pt-2.5 pb-5 md:-mx-5 md:px-5">
        <button
          type="submit"
          disabled={pending}
          className="key-pressed relative flex h-[52px] w-full items-center justify-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-70"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-display-foreground shadow-(--glow)" />
          <span className="caps-label indent-[0.14em] text-[13px]">{pending ? "Saving…" : submitLabel}</span>
        </button>
      </div>
    </form>
  );
}

function KindIcon({ kind }: { kind: PanKind }) {
  return (
    <svg width="40" height="30" viewBox="0 0 40 30" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden>
      {kind === "round" && <circle cx="20" cy="15" r="12" />}
      {kind === "rect" && <rect x="5" y="6" width="30" height="18" />}
      {kind === "ring" && (
        <>
          <circle cx="20" cy="15" r="12" />
          <circle cx="20" cy="15" r="4" />
        </>
      )}
      {kind === "muffin" &&
        [11, 20, 29].flatMap((x) => [10, 20].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" />))}
    </svg>
  );
}

/** The pan in plan, in the display's light ink, with a width rule. */
function PlanDrawing({ kind, pan }: { kind: PanKind; pan: Pan | null }) {
  let shape: React.ReactNode = null;
  let ruleW = 0;
  if (kind === "round") {
    shape = <circle cx="60" cy="38" r="30" />;
    ruleW = 60;
  } else if (kind === "rect") {
    const w = pan?.widthCm ?? 9;
    const l = pan?.lengthCm ?? 13;
    const k = Math.min(100 / Math.max(w, l), 64 / Math.min(w, l));
    const rw = Math.max(w, l) * k;
    const rh = Math.min(w, l) * k;
    shape = <rect x={60 - rw / 2} y={38 - rh / 2} width={rw} height={rh} />;
    ruleW = rw;
  } else if (kind === "ring") {
    shape = (
      <>
        <circle cx="60" cy="38" r="30" />
        <circle cx="60" cy="38" r="10" />
      </>
    );
  } else {
    shape = [30, 50, 70, 90].flatMap((x) => [26, 50].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="9" />));
  }
  const x = 60 - ruleW / 2;
  return (
    <svg width="120" height="84" viewBox="0 0 120 84" fill="none" aria-hidden className="flex-none">
      <g stroke="#ECEAE4" strokeWidth="1" opacity={pan ? 1 : 0.4}>
        {shape}
      </g>
      {ruleW > 0 && <path d={`M${x} 78h${ruleW}M${x} 75v6M${x + ruleW} 75v6`} stroke="var(--display-muted)" strokeWidth="0.8" />}
    </svg>
  );
}
