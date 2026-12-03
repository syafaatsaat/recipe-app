import type { ScaleNote } from "@/lib/recipes/scale-view";

/** Scaling notes as status lights: a lit dot, a caps label, the sentence. Between the
 *  scale controls and the ingredients, never a modal (doc §8). */
export function WarningList({ notes }: { notes: readonly ScaleNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul aria-label="Scaling notes" className="mx-4 mt-3 flex flex-col gap-2">
      {notes.map((n) => (
        <li key={n.text} role="note" className="grid grid-cols-[14px_minmax(0,1fr)] items-start gap-2.5 rounded-[10px] border border-border bg-card px-3 py-2.5">
          <span aria-hidden className="mt-1 size-[9px] rounded-full bg-led shadow-[0_0_0_3px_color-mix(in_srgb,var(--led)_22%,transparent),0_0_8px_color-mix(in_srgb,var(--led)_45%,transparent)]" />
          <span>
            <span className="caps-label block text-signal">{n.label}</span>
            <span className="text-sm leading-[1.45]">{n.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
