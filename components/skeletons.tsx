// Loading states in direction L (doc §8): each skeleton has the shape of its screen, so
// nothing jumps when the content arrives. Static parts of the instrument (the display,
// the dial's ticks, the table header) render for real; only data is a placeholder.
// Hidden from screen readers apart from one status line.
import { cn } from "cn";
import { ScaleDial } from "@/components/recipes/view/scale-bar";
import { SPEC_COLUMNS } from "@/components/recipes/view/ingredient-line";

/** A placeholder bar or block in the recessed grey. Pulses only without reduced motion. */
function Bar({ className }: { className?: string }) {
  return <div className={cn("rounded-[3px] bg-muted motion-safe:animate-pulse", className)} />;
}

function Status({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

const ROW_WIDTHS = ["w-40", "w-32", "w-24", "w-36", "w-28", "w-44"];

/** The recipe page: photo, title, the display reading ×— with an idle dial, keys, the table. */
export function RecipeSkeleton() {
  return (
    <Status label="Loading recipe…" className="flex flex-col lg:grid lg:grid-cols-[416px_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:px-2">
      <div className="flex flex-col">
      <div className="px-4 pt-2 pb-4">
        <Bar className="h-[220px] w-full rounded-none md:h-[300px] lg:h-[220px]" />
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-2">
        <Bar className="h-7 w-4/5" />
        <Bar className="h-7 w-1/2" />
        <Bar className="mt-1.5 h-3.5 w-52" />
        <Bar className="h-3.5 w-64" />
      </div>
      <div className="mx-4 mt-5 flex flex-col gap-3">
        <div className="display-panel rounded-[14px] px-4 pt-3.5 pb-4">
          <span className="caps-label text-display-muted">Scale</span>
          <div className="mt-1 font-mono text-[40px] leading-none font-semibold text-display-muted">×—</div>
          <ScaleDial factor={null} />
        </div>
        <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.4fr)] gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="key h-12 rounded-lg" />
          ))}
        </div>
        <div className="recessed h-11 w-[200px] rounded-[10px]" />
      </div>
      </div>
      <div className="px-4 pt-7 lg:pt-2">
        <h2 className="text-lg text-muted-foreground">Ingredients</h2>
        <div className={cn(SPEC_COLUMNS, "caps-label border-b border-foreground pt-3 pb-1.5 text-muted-foreground")}>
          <span>Qty</span>
          <span>Ingredient</span>
          <span className="text-right">Base</span>
        </div>
        {ROW_WIDTHS.map((w, i) => (
          <div key={i} className={cn(SPEC_COLUMNS, "items-center border-b border-border py-3.5")}>
            <Bar className="h-3.5 w-16" />
            <Bar className={cn("h-3.5", w)} />
            <span />
          </div>
        ))}
      </div>
    </Status>
  );
}

/** The list's count row and rows: a framed square and two lines each. */
export function ListSkeleton() {
  return (
    <Status label="Loading recipes…">
      <div className="flex items-center gap-2.5 pb-2.5">
        <span className="display-panel flex h-8 items-center rounded-md px-2.5 font-mono text-sm font-semibold text-display-muted">———</span>
        <Bar className="h-3 w-20" />
      </div>
      <div className="flex flex-col border-t border-foreground lg:grid lg:grid-cols-2 lg:gap-x-10">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3 border-b border-border py-3">
            <Bar className="size-[76px] rounded-none" />
            <div className="flex flex-col gap-2">
              <Bar className={cn("h-4", ROW_WIDTHS[i])} />
              <Bar className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    </Status>
  );
}

/** A labelled field: caps label above a field-sized block. */
function Field({ label, className }: { label: string; className?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="caps-label text-muted-foreground">{label}</span>
      <Bar className={cn("h-11 rounded-lg", className)} />
    </div>
  );
}

/** The editor (new and edit): header, cover, title, yield/pan, then ingredient rows. */
export function EditorSkeleton() {
  return (
    <Status label="Loading the editor…" className="flex flex-col gap-5 px-4 pb-32">
      <div className="flex h-11 items-center justify-between">
        <Bar className="h-4 w-20" />
        <Bar className="h-3 w-24" />
      </div>
      <div className="h-[150px] border border-dashed border-input" />
      <Field label="Title" />
      <Field label="Short description (optional)" className="h-16" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Makes" />
        <Field label="Pan" />
      </div>
      <h2 className="pt-2 text-lg text-muted-foreground">Ingredients</h2>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-2 border-b border-border pb-4">
          <div className="grid grid-cols-[80px_80px_minmax(0,1fr)] gap-2">
            <Bar className="h-11 rounded-lg" />
            <Bar className="h-11 rounded-lg" />
            <Bar className="h-11 rounded-lg" />
          </div>
          <Bar className="h-9 w-40 rounded-md" />
        </div>
      ))}
    </Status>
  );
}

/** The import review: source, photo and title, then ingredient lines with their chips. */
export function ReviewSkeleton() {
  return (
    <Status label="Loading the import…" className="flex flex-col gap-4 px-4 pt-3 pb-12">
      <div className="recessed h-[46px] rounded-[10px]" />
      <div className="flex gap-3.5">
        <Bar className="size-[76px] flex-none rounded-none" />
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <Bar className="h-6 w-4/5" />
          <Bar className="h-3.5 w-40" />
        </div>
      </div>
      <h2 className="border-t border-border pt-5 text-lg text-muted-foreground">Check the ingredients</h2>
      {ROW_WIDTHS.slice(0, 4).map((w, i) => (
        <div key={i} className="flex flex-col gap-2.5 border-b border-border pb-3.5">
          <Bar className={cn("h-3", w)} />
          <div className="flex gap-2">
            <Bar className="h-8 w-12 rounded-md" />
            <Bar className="h-8 w-14 rounded-md" />
            <Bar className="h-8 w-32 rounded-md" />
          </div>
        </div>
      ))}
    </Status>
  );
}
