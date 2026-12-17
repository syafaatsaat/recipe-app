import { cn } from "cn";
import { Fractions } from "@/components/fractions";
import { CHIP_FACTORS, CHIP_LABELS, type ChipFactor } from "@/lib/recipes/scale-view";

// Doc §8, direction L: the ×factor is a dark display with a ½–3 dial, and the scale
// chips are keys with an indicator light on the pressed one.
const DIAL_MIN = 0.5;
const DIAL_MAX = 3;
const at = (f: number) => `${((f - DIAL_MIN) / (DIAL_MAX - DIAL_MIN)) * 100}%`;
const TICKS = Array.from({ length: 26 }, (_, i) => Math.round((DIAL_MIN + i * 0.1) * 10) / 10);
const MAJOR: Record<number, string> = { 0.5: "½", 1: "1", 2: "2", 3: "3" };

/** The ½–3 dial under a display readout. Outside the range it says so instead of pinning the
 *  needle; with no factor (while loading) it shows the ticks only. */
export function ScaleDial({ factor }: { factor: number | null }) {
  const off = factor !== null && (factor < DIAL_MIN || factor > DIAL_MAX);
  return (
    <div aria-hidden className="relative mx-1 mt-3 h-[46px]">
      {TICKS.map((t) => (
        <span
          key={t}
          className={cn("absolute bottom-4 w-px bg-display-muted", MAJOR[t] ? "h-[22px]" : t % 0.5 === 0 ? "h-3.5" : "h-2")}
          style={{ left: at(t) }}
        />
      ))}
      {Object.entries(MAJOR).map(([f, label]) => (
        <span key={f} className="absolute bottom-0 -translate-x-1/2 font-mono text-[10px] font-medium text-display-muted" style={{ left: at(Number(f)) }}>
          {label}
        </span>
      ))}
      {factor === null ? null : off ? (
        <span className={cn("absolute bottom-4 flex items-center gap-1 font-mono text-[10px] font-semibold text-display-foreground", factor > DIAL_MAX ? "right-0" : "left-0")}>
          {factor < DIAL_MIN && "◂ "}OFF SCALE{factor > DIAL_MAX && " ▸"}
        </span>
      ) : (
        <span
          className="absolute bottom-3.5 -ml-px h-8 w-0.5 bg-display-foreground shadow-(--glow) motion-safe:transition-[left] motion-safe:duration-300"
          style={{ left: at(factor) }}
        />
      )}
    </div>
  );
}

/** A physical-looking key; the pressed one is dark with its light on. */
export function keyClass(on: boolean) {
  return cn(
    "relative h-12 min-w-0 rounded-lg font-mono text-[14px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    on ? "key-pressed" : "key",
  );
}

export function KeyLight({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("absolute top-1.5 right-1.5 size-[5px] rounded-full", on ? "bg-display-foreground shadow-(--glow)" : "bg-border")}
    />
  );
}

export function ScaleBar({
  active,
  factor,
  factorValue,
  modeLabel,
  moreLabel,
  onChip,
  onMore,
  children,
}: {
  active: ChipFactor | "more";
  /** the ×factor readout */
  factor: string;
  /** the same factor as a number, for the dial */
  factorValue: number;
  /** what set the factor: "Base", "Factor", "Yield", "Pan · 9×13" */
  modeLabel: string;
  moreLabel: string;
  onChip: (f: ChipFactor) => void;
  onMore: () => void;
  /** the unit switch row */
  children: React.ReactNode;
}) {
  return (
    <div className="mx-4 mt-5 flex flex-col gap-3">
      <div className="display-panel rounded-[14px] px-4 pt-3.5 pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="caps-label text-display-muted">Scale</span>
          <span className="caps-label truncate text-display-muted">{modeLabel}</span>
        </div>
        <output aria-live="polite" aria-label="Scale factor" className="mt-1 block font-mono text-[40px] leading-none font-semibold tracking-[-0.02em] text-display-foreground">
          <Fractions text={factor} />
        </output>
        <ScaleDial factor={factorValue} />
      </div>
      <div role="group" aria-label="Scale" className="grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.4fr)] gap-1.5">
        {CHIP_FACTORS.map((f) => (
          <button key={f} type="button" aria-pressed={active === f} onClick={() => onChip(f)} className={keyClass(active === f)}>
            <KeyLight on={active === f} />
            <Fractions text={CHIP_LABELS[f]} />
          </button>
        ))}
        <button
          type="button"
          aria-pressed={active === "more"}
          aria-haspopup="dialog"
          onClick={onMore}
          className={cn(keyClass(active === "more"), "truncate px-2 font-sans text-[13px]")}
        >
          <KeyLight on={active === "more"} />
          {moreLabel}
        </button>
      </div>
      {children}
    </div>
  );
}
