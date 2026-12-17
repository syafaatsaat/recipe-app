// Numbers in step text (docs/design.md §5 rule 15). The stored text never changes:
// this only splits it into segments the page can show. Pure: no I/O.
import { amountFor, asEntered, roundCount } from "./amount";
import { formatUSNumber } from "./format";
import { parseQuantity } from "./quantity";
import { scalesWithFactor } from "./scale";
import type { IngredientInput, Pan, RenderInput } from "./schemas";
import { findUnit, UNITS, type UnitSystem } from "./units";

export type StepSegment =
  | { kind: "text"; text: string }
  /** `text` is the scaled or converted amount, or count; `original` is what the step says */
  | { kind: "amount"; text: string; original: string }
  /** `text` as written ("350°F"); `converted` in the page's system ("175 °C") */
  | { kind: "temperature"; text: string; converted: string }
  /** a size matching the recipe's pan, in pan mode: the page names the chosen pan */
  | { kind: "pan"; text: string; article: string | null; noun: string };

export interface StepContext {
  recipe: RenderInput;
  factor: number;
  units: UnitSystem;
  /** factor 1 in the source system (rule 9): the text as written */
  original: boolean;
  /** pan mode with a pan other than the recipe's */
  panMode: boolean;
}

// ── Patterns ─────────────────────────────────────────────────────────────────

const GLYPH = "[¼½¾⅓⅔⅛⅜⅝⅞]";
/** "1 1/2", "1-1/2", "1/2", "1½", "1.5", ".5", "2", "½" */
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+-\\d+\\/\\d+|\\d+\\/\\d+|\\d+\\s?${GLYPH}|\\d*\\.\\d+|\\d+|${GLYPH})`;
const RANGE = `${NUM}(?:\\s*(?:[-–—]|to)\\s*${NUM})?`;
/** not inside a word, a decimal, a fraction or a hyphenated run */
const START = "(?<![\\w.\\/-])";

// Every unit name except the one-letter t, T and c, and spellings ending in a dot,
// which would swallow a full stop ("Add 1 tsp."). Longest first, so "cups" beats "c".
const UNIT_NAMES = Object.values(UNITS)
  .flatMap((u) => [u.code, ...u.aliases])
  .filter((a) => !a.includes("_") && !a.endsWith(".") && !["t", "T", "c"].includes(a))
  .sort((a, b) => b.length - a.length)
  .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s"));
// The number and unit are separated by spaces only: "2-quart" is a size, not an amount.
const AMOUNT = new RegExp(`${START}(${RANGE})\\s*(${UNIT_NAMES.join("|")})(?![\\w])`, "gi");

/** A whole number on its own, followed by a word: a count, if it names a count line. */
const COUNT = new RegExp(`${START}(\\d+)(?=\\s+\\p{L})`, "gu");

const TEMPERATURES = [
  /(?<![\w.])(\d{2,3})\s*[°º˚]\s*([FC])(?:ahrenheit|elsius)?\b/gi,
  /(?<![\w.])(\d{2,3})\s*degrees?\s+(F|C|Fahrenheit|Celsius)\b/gi,
  // without a degree sign only 3-digit numbers ("350F", "180c")
  /(?<![\w.])(\d{3})\s?([FC])\b/gi,
];

const PAN_WORDS = "round|square|rectangular|rectangle|loaf|springform|bundt|tube|cake|baking|metal|glass|deep|shallow|sheet|ring";
const PAN = new RegExp(
  `(?:\\b(a|an)\\s+)?${START}(\\d+(?:\\.\\d+)?)(?:\\s*(?:x|×|by)\\s*(\\d+(?:\\.\\d+)?))?\\s*-?\\s*` +
    `(inches|inch|in\\.|in|cm|centimet(?:er|re)s?|["”″])` +
    `(?:[\\s-]+(?:${PAN_WORDS}))*[\\s-]+(pans?|tins?|dish(?:es)?|springforms?|skillets?|rings?|moulds?|molds?)\\b`,
  "gi",
);

const TIME = /\b\d+(?:\s*[-–]\s*\d+)?\s*(?:minutes?|mins?|hours?|hrs?|h)\b/i;

/** Whether a step mentions a time ("bake 45 minutes"), which scaling doesn't change. */
export function mentionsTime(text: string): boolean {
  return TIME.test(text);
}

// ── Rendering ────────────────────────────────────────────────────────────────

interface Hit { start: number; end: number; segment: StepSegment | null }

export function renderStep(text: string, ctx: StepContext): StepSegment[] {
  if (text === "") return [];
  if (ctx.original) return [{ kind: "text", text }];

  const hits: Hit[] = [];
  const collect = (re: RegExp, make: (m: RegExpExecArray) => StepSegment | null) => {
    for (const m of text.matchAll(re)) {
      const segment = make(m);
      // a segment replaces what it read, which for a count can run past the number ("2 eggs")
      const read = segment?.kind === "amount" ? segment.original : m[0];
      hits.push({ start: m.index, end: m.index + read.length, segment });
    }
  };
  if (ctx.panMode && ctx.recipe.pan) {
    const pan = ctx.recipe.pan;
    collect(PAN, (m) => panSegment(m, pan));
  }
  for (const re of TEMPERATURES) collect(re, (m) => temperatureSegment(m, ctx.units));
  collect(AMOUNT, (m) => amountSegment(m, text, ctx));
  collect(COUNT, (m) => countSegment(m, text, ctx));

  // earliest first (a stable sort, so at one position pans beat temperatures beat amounts beat counts);
  // a match that overlaps an earlier one is dropped
  hits.sort((a, b) => a.start - b.start);
  const out: StepSegment[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at || h.segment === null) continue;
    if (h.start > at) out.push({ kind: "text", text: text.slice(at, h.start) });
    out.push(h.segment);
    at = h.end;
  }
  if (at < text.length) out.push({ kind: "text", text: text.slice(at) });
  return out;
}

function amountSegment(m: RegExpExecArray, text: string, ctx: StepContext): StepSegment | null {
  const q = parseQuantity(m[1]);
  const unit = findUnit(m[2]);
  if (!q.ok || q.quantity === null || !unit) return null;
  const line = namedLine(text.slice(m.index + m[0].length), ctx.recipe.ingredients)?.line;
  const ing: IngredientInput = {
    id: "step",
    name: line?.name ?? "",
    preparation: null,
    rule: line?.rule ?? "linear",
    densityGPerMl: line?.densityGPerMl ?? null,
    eachG: line?.eachG ?? null,
    preferMassInMetric: line?.preferMassInMetric ?? true,
    isEgg: false,
    quantity: q.quantity,
    quantityMax: q.quantityMax,
    unitCode: unit.code,
  };
  const out = amountFor(ing, ctx.factor, ctx.units).text;
  if (out === null || out === asEntered(ing)) return null;
  return { kind: "amount", text: out, original: m[0] };
}

/** Where the words naming an amount's ingredient end: punctuation, the next number, or a joining word. */
const PHRASE_END = /[,.;:!?()]|\d|[¼½¾⅓⅔⅛⅜⅝⅞]|\b(?:and|or|with|then|into|until|over|while|plus)\b/i;

interface Named { line: IngredientInput; /** where the name starts and ends in `after` */ at: number; end: number }

/**
 * The ingredient line the words after an amount name: a line's whole name or its
 * name's last word, whichever comes first in the phrase; at the same place, the longer.
 */
function namedLine(after: string, lines: readonly IngredientInput[]): Named | null {
  const stop = after.search(PHRASE_END);
  const phrase = stop < 0 ? after : after.slice(0, stop);
  let best: (Named & { len: number }) | null = null;
  for (const l of lines) {
    const name = l.name.trim().toLowerCase();
    if (name === "") continue;
    for (const w of [name, name.split(/\s+/).pop()!]) {
      // either number: "1 egg" names the line "large eggs", "2 berries" the line "berry"
      const one = inflect(w, 1);
      const forms = [one, inflect(one, 2)].map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const m = new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.join("|")})(?![\\p{L}\\p{N}])`, "iu").exec(phrase);
      if (m && (!best || m.index < best.at || (m.index === best.at && w.length > best.len))) {
        best = { line: l, at: m.index, end: m.index + m[0].length, len: w.length };
      }
    }
  }
  return best;
}

/**
 * "Add 3 of the eggs", "2 large eggs": a whole number followed, within two words, by the
 * name of a line without a unit scales and rounds like that line. Fractions ("2/3 of the
 * filling") are proportions and never get here.
 */
function countSegment(m: RegExpExecArray, text: string, ctx: StepContext): StepSegment | null {
  const n = Number(m[1]);
  const start = m.index + m[0].length;
  const after = text.slice(start);
  const counts = ctx.recipe.ingredients.filter((l) => l.unitCode === null && l.quantity !== null);
  const named = namedLine(after, counts);
  if (!named || !scalesWithFactor(named.line.rule) || n === 0) return null;
  const between = after.slice(0, named.at).trim();
  if (between.split(/\s+/).filter(Boolean).length > 2) return null;
  const v = roundCount(named.line, n * ctx.factor);
  if (v === n) return null;
  const num = formatUSNumber(v);
  // "2 eggs" → "1 egg": with the name right after the number, its plural follows the count
  if (between === "") {
    const end = start + named.end;
    const words = text.slice(start, end);
    return { kind: "amount", text: num + inflect(words, v), original: text.slice(m.index, end) };
  }
  return { kind: "amount", text: num, original: m[1] };
}

/** The last word of `words` made singular for 1 or less, plural above. */
function inflect(words: string, v: number): string {
  return words.replace(/\p{L}+$/u, (w) => (v <= 1 ? singular(w) : plural(w)));
}
function singular(w: string): string {
  if (/[^aeiou]ies$/i.test(w)) return w.slice(0, -3) + "y";
  if (/(?:s|x|z|ch|sh|o)es$/i.test(w)) return w.slice(0, -2);
  if (/[^s]s$/i.test(w)) return w.slice(0, -1);
  return w;
}
function plural(w: string): string {
  if (/[^s]s$/i.test(w)) return w;
  if (/[^aeiou]y$/i.test(w)) return w.slice(0, -1) + "ies";
  if (/(?:s|x|z|ch|sh|o)$/i.test(w)) return w + "es";
  return w + "s";
}

const fToC = (f: number) => Math.round(((f - 32) * 5) / 9 / 5) * 5;
const cToF = (c: number) => Math.round(((c * 9) / 5 + 32) / 5) * 5;

function temperatureSegment(m: RegExpExecArray, units: UnitSystem): StepSegment | null {
  const value = Number(m[1]);
  const isF = m[2][0].toUpperCase() === "F";
  if (isF === (units === "us")) return null;
  return { kind: "temperature", text: m[0], converted: isF ? `${fToC(value)} °C` : `${cToF(value)} °F` };
}

const PAN_TOLERANCE_CM = 0.6;
const CM_PER_IN = 2.54;

function panSegment(m: RegExpExecArray, pan: Pan): StepSegment | null {
  const k = /^c/i.test(m[4]) ? 1 : CM_PER_IN;
  const a = Number(m[2]) * k;
  const b = m[3] === undefined ? null : Number(m[3]) * k;
  const near = (x: number | null, y: number) => x !== null && Math.abs(x - y) <= PAN_TOLERANCE_CM;
  const matches =
    b === null
      ? near(pan.diameterCm, a) || (near(pan.widthCm, a) && near(pan.lengthCm, a))
      : (near(pan.widthCm, a) && near(pan.lengthCm, b)) || (near(pan.widthCm, b) && near(pan.lengthCm, a));
  if (!matches) return null;
  return { kind: "pan", text: m[0], article: m[1] ?? null, noun: m[5] };
}
