// One quantity → display text: the render pipeline of docs/design.md §5, steps 1–4.
// Shared by the ingredient list and the amounts inside step text (rule 15).
import { convert } from "./convert";
import { formatParts, formatPart, formatRange, formatUSNumber } from "./format";
import {
  BEATEN_EGG_ML_PER_EGG, metricPart, roundHalf, roundMetric, snapCount, snapUS, splitEggs, usParts,
  US_MASS_LADDER, US_VOLUME_LADDER, type Part,
} from "./rounding";
import { scalesWithFactor } from "./scale";
import type { IngredientInput } from "./schemas";
import { fromBase, toBase, UNITS, type UnitSystem } from "./units";

/** The quantity exactly as entered, formatted. */
export function asEntered(ing: IngredientInput): string | null {
  if (ing.quantity === null) return null;
  if (ing.quantityMax !== null) return formatRange(ing.quantity, ing.quantityMax, ing.unitCode);
  return formatPart({ kind: "qty", value: ing.quantity, unit: ing.unitCode });
}

export interface Amount { text: string | null; includesName: boolean }
const plain = (text: string | null): Amount => ({ text, includesName: false });

export function amountFor(ing: IngredientInput, factor: number, units: UnitSystem): Amount {
  if (ing.quantity === null) return plain(null);
  const f = scalesWithFactor(ing.rule) ? factor : 1;
  const sameSystem = ing.unitCode === null || UNITS[ing.unitCode].system === units;
  if (f === 1 && sameSystem) return plain(asEntered(ing));

  const q = ing.quantity * f;
  const qMax = ing.quantityMax === null ? null : ing.quantityMax * f;

  if (ing.unitCode === null) return countAmount(ing, q, qMax, units);

  // rule 16: a US volume under ¼ cup stays in spoons in the Metric view
  const def = UNITS[ing.unitCode];
  if (units === "metric" && def.system === "us" && def.dimension === "volume") {
    const top = usParts(toBase(qMax ?? q, ing.unitCode), US_VOLUME_LADDER, false)[0];
    if (top.kind !== "qty" || top.unit !== "cup") {
      if (f === 1) return plain(asEntered(ing));
      const base = toBase(q, ing.unitCode);
      return plain(
        qMax === null
          ? formatParts(usParts(base, US_VOLUME_LADDER))
          : rangeText(base, toBase(qMax, ing.unitCode), "volume", "us"),
      );
    }
  }

  const conv = convert(q, ing.unitCode, ing, units);
  if (qMax !== null) {
    const convMax = convert(qMax, ing.unitCode, ing, units);
    return plain(rangeText(conv.base, convMax.base, conv.dimension, units));
  }
  const parts: Part[] =
    units === "us"
      ? usParts(conv.base, conv.dimension === "volume" ? US_VOLUME_LADDER : US_MASS_LADDER)
      : [metricPart(conv.base, conv.dimension)];
  return plain(formatParts(parts));
}

/** A count rounded as its line rounds: eggs to whole eggs, other count_round to ½, else US fractions. */
export function roundCount(ing: IngredientInput, v: number): number {
  return ing.rule !== "count_round" ? snapCount(v) : ing.isEgg ? Math.max(1, Math.round(v)) : roundHalf(v);
}

function countAmount(ing: IngredientInput, q: number, qMax: number | null, units: UnitSystem): Amount {
  const round = (v: number): number => roundCount(ing, v);
  // rule 11: ranges round each end (eggs to whole eggs, no beaten remainder)
  if (qMax !== null) return plain(formatRange(round(q), round(qMax), null));
  if (ing.rule === "count_round" && ing.isEgg) return { text: eggText(q, units, ing.eachG), includesName: true };
  return plain(formatUSNumber(round(q)));
}

/** Rule 6: "2 eggs + 2 tbsp beaten egg". */
function eggText(q: number, units: UnitSystem, eachG: number | null): string {
  const { whole, beaten } = splitEggs(q);
  const pieces: string[] = [];
  if (whole > 0) pieces.push(`${whole} ${whole === 1 ? "egg" : "eggs"}`);
  if (beaten > 0) {
    const parts: Part[] =
      units === "us"
        ? usParts(beaten * BEATEN_EGG_ML_PER_EGG, US_VOLUME_LADDER)
        : [eachG !== null ? metricPart(beaten * eachG, "mass") : metricPart(beaten * BEATEN_EGG_ML_PER_EGG, "volume")];
    pieces.push(`${formatParts(parts)} beaten egg`);
  }
  return pieces.join(" + ");
}

/** Rule 11: both ends in one unit, picked from the larger end; no two-part. */
function rangeText(minBase: number, maxBase: number, dim: "volume" | "mass", units: UnitSystem): string {
  if (units === "us") {
    const [top] = usParts(maxBase, dim === "volume" ? US_VOLUME_LADDER : US_MASS_LADDER, false);
    if (top.kind !== "qty" || top.unit === null) return formatPart(top);
    const min = Math.max(1 / 8, snapUS(fromBase(minBase, top.unit)));
    return formatRange(min, top.value, top.unit);
  }
  const top = metricPart(maxBase, dim);
  if (top.kind !== "qty" || top.unit === null) return formatPart(top);
  const big = top.unit === "kg" || top.unit === "l";
  const min = big ? Math.round(minBase / 10) / 100 : Math.max(0.5, roundMetric(minBase));
  return formatRange(min, top.value, top.unit);
}
