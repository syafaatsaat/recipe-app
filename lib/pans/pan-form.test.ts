import { describe, expect, it } from "vitest";
import { emptyPanForm, panToForm, parsePanForm, parseSize, suggestedPanName, type PanFormValues } from "./pan-form";

const form = (over: Partial<PanFormValues>): PanFormValues => ({ ...emptyPanForm(), ...over });

describe("parseSize", () => {
  it.each([
    ["9", 9], ["9.5", 9.5], ["9,5", 9.5], ["9½", 9.5], ["9 1/2", 9.5], ["½", 0.5], ["1/4", 0.25], [" 10 ", 10],
  ])("%s → %d", (t, n) => expect(parseSize(t)).toBeCloseTo(n));
  it("empty is null", () => expect(parseSize("  ")).toBeNull());
  it.each(["abc", "9 in", "0", "-2", "1/0", "/"])("%s is not a size", (t) => expect(parseSize(t)).toBeNaN());
});

describe("suggestedPanName", () => {
  it("names each kind from its sizes", () => {
    expect(suggestedPanName(form({ across: "10" }))).toBe("10 in round");
    expect(suggestedPanName(form({ unit: "cm", across: "25" }))).toBe("25 cm round");
    expect(suggestedPanName(form({ kind: "rect", width: "9", length: "13" }))).toBe("9×13 in rectangle");
    expect(suggestedPanName(form({ kind: "rect", width: "8", length: "8" }))).toBe("8×8 in square");
    expect(suggestedPanName(form({ kind: "ring", holds: "12" }))).toBe("12-cup bundt");
    expect(suggestedPanName(form({ kind: "ring", unit: "cm", holds: "2.5" }))).toBe("2.5 L bundt");
    expect(suggestedPanName(form({ kind: "muffin", count: "24" }))).toBe("24-cup muffin tin");
  });
  it("is null until the sizes are complete", () => {
    expect(suggestedPanName(form({}))).toBeNull();
    expect(suggestedPanName(form({ kind: "rect", width: "9" }))).toBeNull();
    expect(suggestedPanName(form({ kind: "ring", holds: "x" }))).toBeNull();
    expect(suggestedPanName(form({ kind: "muffin", count: "6.5" }))).toBeNull();
  });
});

describe("parsePanForm", () => {
  it("stores a round pan in cm, with its depth", () => {
    expect(parsePanForm(form({ across: "10", depth: "2" }))).toEqual({
      ok: true,
      pan: { label: "10 in round", shape: "round", diameterCm: 25.4, widthCm: null, lengthCm: null, depthCm: 5.08, volumeMl: null, cupCount: null },
    });
  });

  it("keeps a typed name and cm sizes", () => {
    const r = parsePanForm(form({ unit: "cm", across: "24", name: "  Mum's tin " }));
    expect(r).toMatchObject({ ok: true, pan: { label: "Mum's tin", diameterCm: 24, depthCm: null } });
  });

  it("calls equal sides a square, else a rectangle", () => {
    expect(parsePanForm(form({ kind: "rect", width: "9", length: "13" }))).toMatchObject({
      ok: true, pan: { shape: "rectangle", widthCm: 22.86, lengthCm: 33.02 },
    });
    expect(parsePanForm(form({ kind: "rect", width: "8", length: "8" }))).toMatchObject({ ok: true, pan: { shape: "square" } });
  });

  it("stores a bundt's volume from cups or litres", () => {
    expect(parsePanForm(form({ kind: "ring", holds: "10" }))).toMatchObject({ ok: true, pan: { shape: "bundt", volumeMl: 2365.9 } });
    expect(parsePanForm(form({ kind: "ring", unit: "cm", holds: "2.4" }))).toMatchObject({ ok: true, pan: { volumeMl: 2400, label: "2.4 L bundt" } });
  });

  it("stores a muffin tin's cup count", () => {
    expect(parsePanForm(form({ kind: "muffin", count: "24" }))).toMatchObject({ ok: true, pan: { shape: "muffin", cupCount: 24 } });
  });

  it("says what's missing or wrong, per field", () => {
    expect(parsePanForm(form({}))).toEqual({ ok: false, errors: { across: "Enter a size." } });
    expect(parsePanForm(form({ kind: "rect", width: "nine", length: "50" }))).toEqual({
      ok: false,
      errors: { width: "Use a number of inches, like 9 or 9.5.", length: "That’s bigger than an oven. Up to 39 in." },
    });
    expect(parsePanForm(form({ unit: "cm", across: "20", depth: "40" }))).toEqual({ ok: false, errors: { depth: "Up to 30 cm deep." } });
    expect(parsePanForm(form({ across: "9", depth: "deep" }))).toEqual({ ok: false, errors: { depth: "Use a number of inches, or leave it empty." } });
    expect(parsePanForm(form({ kind: "ring" }))).toEqual({ ok: false, errors: { holds: "Enter how many cups it holds." } });
    expect(parsePanForm(form({ kind: "ring", unit: "cm" }))).toEqual({ ok: false, errors: { holds: "Enter how many litres it holds." } });
    expect(parsePanForm(form({ kind: "ring", holds: "x" }))).toEqual({ ok: false, errors: { holds: "Use a number, like 10." } });
    expect(parsePanForm(form({ kind: "ring", holds: "50" }))).toEqual({ ok: false, errors: { holds: "Up to 42 cups." } });
    expect(parsePanForm(form({ kind: "ring", unit: "cm", holds: "11" }))).toEqual({ ok: false, errors: { holds: "Up to 10 litres." } });
    expect(parsePanForm(form({ kind: "muffin" }))).toEqual({ ok: false, errors: { count: "Enter how many cups it has." } });
    expect(parsePanForm(form({ kind: "muffin", count: "6.5" }))).toEqual({ ok: false, errors: { count: "Use a whole number, like 12." } });
    expect(parsePanForm(form({ kind: "muffin", count: "60" }))).toEqual({ ok: false, errors: { count: "Up to 48 cups." } });
    expect(parsePanForm(form({ across: "9", name: "x".repeat(61) }))).toEqual({ ok: false, errors: { name: "Keep the name under 60 characters." } });
  });
});

describe("panToForm", () => {
  it("round-trips each kind", () => {
    for (const v of [
      form({ across: "10", depth: "2" }),
      form({ kind: "rect", width: "9", length: "13" }),
      form({ kind: "ring", holds: "10" }),
      form({ kind: "muffin", count: "12" }),
      form({ unit: "cm", across: "24" }),
    ]) {
      const r = parsePanForm(v);
      if (!r.ok) throw new Error("invalid");
      expect(parsePanForm(panToForm(r.pan, v.unit))).toEqual(r);
    }
  });

  it("maps every stored shape to a kind", () => {
    const base = { label: "x", diameterCm: 20, widthCm: 20, lengthCm: 30, depthCm: null, volumeMl: 2000, cupCount: 6 };
    expect(panToForm({ ...base, shape: "springform" }, "cm").kind).toBe("round");
    expect(panToForm({ ...base, shape: "loaf" }, "cm").kind).toBe("rect");
    expect(panToForm({ ...base, shape: "tube" }, "cm").kind).toBe("ring");
    expect(panToForm({ ...base, shape: "tube" }, "cm").holds).toBe("2");
  });
});
