import { cn } from "cn";
import { Fractions } from "@/components/fractions";
import type { RenderedIngredient } from "@/lib/culinary";
import type { RenderLine } from "@/lib/recipes/render-input";

/** Columns of the ingredient spec table: Qty | Ingredient | Base (doc §8, direction L). */
export const SPEC_COLUMNS = "grid grid-cols-[104px_minmax(0,1fr)_80px] gap-2.5";

/** One row. Base is render()'s `original` (doc §5 rule 5), blank when the amount is as entered. */
export function IngredientLine({ line, amount }: { line: RenderLine; amount: RenderedIngredient | undefined }) {
  const text = amount?.amount ?? null;
  return (
    <li className={cn(SPEC_COLUMNS, "items-baseline border-b border-border py-2.5")}>
      <span
        className={cn(
          "font-mono text-[13.5px] leading-[1.4]",
          !text ? "text-muted-foreground" : amount?.leaveningWarning ? "font-medium text-signal" : "font-medium",
        )}
      >
        {text ? <Fractions text={text} /> : "to taste"}
      </span>
      <span className="text-[15px] leading-[1.4]">
        {!amount?.amountIncludesName && line.input.name}
        {line.input.preparation && <span className="text-muted-foreground">, {line.input.preparation}</span>}
        {line.isOptional && <span className="text-muted-foreground"> (optional)</span>}
        {line.note && <span className="block text-[13px] text-muted-foreground">{line.note}</span>}
        {amount?.leaveningWarning && <span className="mt-0.5 block text-[13px] text-signal">May not rise the same at this size</span>}
      </span>
      <span className="text-right font-mono text-[11.5px] leading-[1.4] text-muted-foreground">
        {amount?.original && (
          <>
            <span className="sr-only">Base amount </span>
            <Fractions text={amount.original} />
          </>
        )}
      </span>
    </li>
  );
}
