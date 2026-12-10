// The "Add a pan" form (doc §8, "Your own pans"): what you type → a pans row in cm.
// Pure: no I/O. The server action validates with the same function.
import type { Pan } from "@/lib/culinary";

type PanShape = Pan["shape"];

export type PanKind = "round" | "rect" | "ring" | "muffin";
export type SizeUnit = "in" | "cm";

/** What the form holds, as typed. Fields the kind doesn't use are ignored. */
export interface PanFormValues {
  kind: PanKind;
  unit: SizeUnit;
  across: string;
  width: string;
  length: string;
  depth: string;
  /** bundt/tube: cups (unit "in") or litres (unit "cm") */
  holds: string;
  count: string;
  /** empty = use the name made from the sizes */
  name: string;
}

export interface PanRow {
  label: string;
  shape: PanShape;
  diameterCm: number | null;
  widthCm: number | null;
  lengthCm: number | null;
  depthCm: number | null;
  volumeMl: number | null;
  cupCount: number | null;
}

export type PanFormField = "across" | "width" | "length" | "depth" | "holds" | "count" | "name";
export type PanFormResult = { ok: true; pan: PanRow } | { ok: false; errors: Partial<Record<PanFormField, string>> };

export const CM_PER_IN = 2.54;
const ML_PER_CUP = 236.588;
const MAX_SIDE_CM = 100;
const MAX_DEPTH_CM = 30;
const MAX_ML = 10_000;
const MAX_CUPS = 48;
export const MAX_NAME = 60;

export function emptyPanForm(unit: SizeUnit = "in"): PanFormValues {
  return { kind: "round", unit, across: "", width: "", length: "", depth: "", holds: "", count: "", name: "" };
}

const FRACTIONS: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** "9", "9.5", "9,5", "9½", "9 1/2" → a positive number; "" → null; anything else → NaN. */
export function parseSize(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  const m = /^(\d+(?:\.\d+)?)?\s*(?:([¼½¾⅓⅔⅛])|(\d+)\/(\d+))?$/.exec(t);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) return NaN;
  let v = m[1] !== undefined ? Number(m[1]) : 0;
  if (m[2]) v += FRACTIONS[m[2]];
  if (m[3]) {
    const den = Number(m[4]);
    if (den === 0) return NaN;
    v += Number(m[3]) / den;
  }
  return v > 0 ? v : NaN;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** 9.0 → "9", 22.86 → "22.9": names stay short */
const short = (n: number) => String(Math.round(n * 10) / 10);

/** The name the form suggests for these sizes, or null while they're incomplete. */
export function suggestedPanName(v: PanFormValues): string | null {
  const u = v.unit;
  if (v.kind === "round") {
    const d = parseSize(v.across);
    return d && d > 0 ? `${short(d)} ${u} round` : null;
  }
  if (v.kind === "rect") {
    const w = parseSize(v.width);
    const l = parseSize(v.length);
    if (!w || !l || !(w > 0) || !(l > 0)) return null;
    return `${short(w)}×${short(l)} ${u} ${w === l ? "square" : "rectangle"}`;
  }
  if (v.kind === "ring") {
    const h = parseSize(v.holds);
    if (!h || !(h > 0)) return null;
    return u === "in" ? `${short(h)}-cup bundt` : `${short(h)} L bundt`;
  }
  const c = parseSize(v.count);
  return c && Number.isInteger(c) ? `${c}-cup muffin tin` : null;
}

/** Validates the form and converts it to a row in cm and ml. */
export function parsePanForm(v: PanFormValues): PanFormResult {
  const errors: Partial<Record<PanFormField, string>> = {};
  const toCm = (n: number) => (v.unit === "in" ? n * CM_PER_IN : n);
  const unitWord = v.unit === "in" ? "inches" : "cm";
  const maxSide = v.unit === "in" ? Math.floor(MAX_SIDE_CM / CM_PER_IN) : MAX_SIDE_CM;

  const side = (field: "across" | "width" | "length"): number | null => {
    const n = parseSize(v[field]);
    if (n === null) errors[field] = "Enter a size.";
    else if (Number.isNaN(n)) errors[field] = `Use a number of ${unitWord}, like 9 or 9.5.`;
    else if (toCm(n) > MAX_SIDE_CM) errors[field] = `That’s bigger than an oven. Up to ${maxSide} ${v.unit}.`;
    else return round2(toCm(n));
    return null;
  };
  const depth = (): number | null => {
    const n = parseSize(v.depth);
    if (n === null) return null;
    if (Number.isNaN(n)) errors.depth = `Use a number of ${unitWord}, or leave it empty.`;
    else if (toCm(n) > MAX_DEPTH_CM) errors.depth = `Up to ${v.unit === "in" ? 11 : MAX_DEPTH_CM} ${v.unit} deep.`;
    else return round2(toCm(n));
    return null;
  };

  const row: PanRow = { label: "", shape: "round", diameterCm: null, widthCm: null, lengthCm: null, depthCm: null, volumeMl: null, cupCount: null };
  if (v.kind === "round") {
    row.diameterCm = side("across");
    row.depthCm = depth();
  } else if (v.kind === "rect") {
    row.widthCm = side("width");
    row.lengthCm = side("length");
    row.depthCm = depth();
    row.shape = row.widthCm !== null && row.widthCm === row.lengthCm ? "square" : "rectangle";
  } else if (v.kind === "ring") {
    row.shape = "bundt";
    const n = parseSize(v.holds);
    const ml = n === null || Number.isNaN(n) ? null : v.unit === "in" ? n * ML_PER_CUP : n * 1000;
    if (n === null) errors.holds = v.unit === "in" ? "Enter how many cups it holds." : "Enter how many litres it holds.";
    else if (ml === null) errors.holds = "Use a number, like 10.";
    else if (ml > MAX_ML) errors.holds = v.unit === "in" ? "Up to 42 cups." : "Up to 10 litres.";
    else row.volumeMl = Math.round(ml * 10) / 10;
  } else {
    row.shape = "muffin";
    const n = parseSize(v.count);
    if (n === null) errors.count = "Enter how many cups it has.";
    else if (Number.isNaN(n) || !Number.isInteger(n)) errors.count = "Use a whole number, like 12.";
    else if (n > MAX_CUPS) errors.count = `Up to ${MAX_CUPS} cups.`;
    else row.cupCount = n;
  }

  const name = v.name.trim() || suggestedPanName(v) || "";
  if (name.length > MAX_NAME) errors.name = `Keep the name under ${MAX_NAME} characters.`;
  row.label = name;

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, pan: row };
}

const fromCm = (cm: number | null, unit: SizeUnit) =>
  cm === null ? "" : short(unit === "in" ? cm / CM_PER_IN : cm);

/** An existing pan back into the form, for editing on the Your pans page. */
export function panToForm(p: PanRow, unit: SizeUnit): PanFormValues {
  const kind: PanKind =
    p.shape === "bundt" || p.shape === "tube" ? "ring"
    : p.shape === "muffin" ? "muffin"
    : p.shape === "round" || p.shape === "springform" || p.shape === "skillet" ? "round"
    : "rect";
  return {
    kind,
    unit,
    across: fromCm(p.diameterCm, unit),
    width: fromCm(p.widthCm, unit),
    length: fromCm(p.lengthCm, unit),
    depth: fromCm(p.depthCm, unit),
    holds: p.volumeMl === null ? "" : short(unit === "in" ? p.volumeMl / ML_PER_CUP : p.volumeMl / 1000),
    count: p.cupCount === null ? "" : String(p.cupCount),
    name: p.label,
  };
}
