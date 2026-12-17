"use client";

// The method, with the numbers in its steps following the scale and units
// (doc §5 rule 15, §8 "Numbers in step text"). The stored text never changes.
import { useId, useState } from "react";
import { Fractions } from "@/components/fractions";
import { ViewablePhoto } from "@/components/photos/photo-viewer";
import type { StepSegment } from "@/lib/culinary";
import type { PhotoUrls } from "@/lib/recipes/editor-state";
import { panPhrase } from "@/lib/recipes/scale-view";
import type { RecipeDraft } from "@/lib/recipes/schema";

export function Method({
  steps,
  segments,
  photos,
  urls,
  pan,
  note,
}: {
  steps: RecipeDraft["steps"];
  /** render()'s steps, one array per step */
  segments: StepSegment[][];
  photos: RecipeDraft["photos"];
  urls: PhotoUrls;
  /** the chosen pan, in pan mode */
  pan: { label: string; preset: boolean } | null;
  /** "Times are for the original recipe…", or null */
  note: string | null;
}) {
  const headingId = useId();
  if (steps.length === 0) return null;
  const photoOf = new Map(photos.map((p) => [p.id, p]));

  return (
    <section className="px-4 pt-8" aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-1.5 text-lg">
        Method
      </h2>
      {note && <p className="pb-2 text-[13px] text-muted-foreground">{note}</p>}
      <ol className="flex flex-col border-t border-foreground text-[15.5px] leading-[1.55]">
        {steps.map((s, i) => {
          const photo = s.photoId ? photoOf.get(s.photoId) : undefined;
          return (
            <li key={i} className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
              <span aria-hidden className="flex h-[26px] items-center justify-center rounded-[4px] border border-foreground font-mono text-xs font-medium">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex flex-col gap-3">
                <p className="whitespace-pre-line">
                  {(segments[i] ?? [{ kind: "text", text: s.body }]).map((seg, j) => (
                    <Segment key={j} seg={seg} pan={pan} />
                  ))}
                </p>
                {photo && (
                  <ViewablePhoto
                    {...urls[photo.id]}
                    width={photo.width}
                    height={photo.height}
                    alt={photo.alt ?? `Step ${i + 1}`}
                    sizes="(max-width: 640px) 90vw, 560px"
                    className="max-h-[320px] w-full border border-foreground"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Segment({ seg, pan }: { seg: StepSegment; pan: { label: string; preset: boolean } | null }) {
  switch (seg.kind) {
    case "text":
      return seg.text;
    case "amount":
      return <Rewritten shown={seg.text} original={seg.original} />;
    case "temperature":
      return (
        <>
          {seg.text} <span className="font-mono text-[14px] text-muted-foreground">({seg.converted})</span>
        </>
      );
    case "pan":
      return pan ? <Rewritten shown={panPhrase(seg, pan.label, pan.preset)} original={seg.text} /> : seg.text;
  }
}

/** A computed number in the step, in the amount style; a tap shows what the step says. */
function Rewritten({ shown, original }: { shown: string; original: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-pressed={open}
        title={`Original: ${original}`}
        className="inline font-mono text-[14.5px] font-medium underline decoration-muted-foreground decoration-dotted underline-offset-4"
      >
        <Fractions text={shown} />
      </button>
      {open && <span className="font-mono text-[12.5px] text-muted-foreground"> (orig. {original})</span>}
    </>
  );
}
