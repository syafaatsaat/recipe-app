import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@/lib/culinary";
import { DEMO_RECIPES } from "./recipes";
import { SAMPLE_CATALOG, SAMPLE_PANS, buildSample, matchSample } from "./sample";

const seed = readFileSync(join(__dirname, "../../supabase/seed.sql"), "utf8");
const num = (v: string) => (v === "null" ? null : Number(v));
const text = (v: string) => (v === "null" ? null : v.replace(/^'|'$/g, ""));

// rows like (null, 'name', '{a,b}', 0.5072, null, 'linear', true, 'baking')
const seedIngredients = new Map(
  [...seed.matchAll(/\(null, '([^']+)',\s*'\{([^}]*)\}',\s*([\d.]+|null),\s*([\d.]+|null),\s*'(\w+)',\s*(true|false),/g)].map(
    ([, name, aliases, density, each, rule, mass]) => [
      name,
      { aliases: aliases ? aliases.split(",") : [], density: num(density), each: num(each), rule, mass: mass === "true" },
    ],
  ),
);
// rows like (null, '8 in round', 'round', 20.32, null, null, 5.08, null, null)
const seedPans = new Map(
  [...seed.matchAll(/\(null, '([^']+)',\s*'(\w+)',\s*([\d.]+|null),\s*([\d.]+|null),\s*([\d.]+|null),\s*([\d.]+|null),\s*([\d.]+|null),\s*(\d+|null)\)/g)].map(
    ([, label, shape, d, w, l, depth, vol, cups]) => [label, { shape: text(shape), d: num(d), w: num(w), l: num(l), depth: num(depth), vol: num(vol), cups: num(cups) }],
  ),
);

describe("the landing sample matches supabase/seed.sql", () => {
  it("parses the seed", () => {
    expect(seedIngredients.size).toBeGreaterThan(10);
    expect(seedPans.size).toBe(8);
  });

  it.each(SAMPLE_CATALOG.map((c) => [c.name, c] as const))("catalog row %s", (name, c) => {
    const row = seedIngredients.get(name);
    expect(row).toBeDefined();
    expect({ aliases: c.aliases, density: c.densityGPerMl, each: c.eachG, rule: c.defaultScalingRule, mass: c.preferMassInMetric }).toEqual(row);
  });

  it("has every preset pan, with the same sizes", () => {
    expect(SAMPLE_PANS.map((p) => p.label).sort()).toEqual([...seedPans.keys()].sort());
    for (const p of SAMPLE_PANS) {
      expect({ shape: p.shape, d: p.diameterCm, w: p.widthCm, l: p.lengthCm, depth: p.depthCm, vol: p.volumeMl, cups: p.cupCount }).toEqual(seedPans.get(p.label));
    }
  });

  it("links the sample's lines the way the seed script would", () => {
    // every name the seed script would match in the catalog, the sample matches too
    for (const l of DEMO_RECIPES[0].sections.flatMap((s) => s.lines)) {
      const inSeed = [...seedIngredients].some(([n, r]) => n === l.name || r.aliases.includes(l.name));
      expect(matchSample(l.name) !== null, l.name).toBe(inSeed);
    }
  });
});

describe("buildSample", () => {
  const { input, lines, draft } = buildSample();

  it("is the butterscotch cake in its 9 in round", () => {
    expect(draft.title).toBe("Butterscotch cake");
    expect(input.pan?.diameterCm).toBe(22.86);
    expect(lines).toHaveLength(12);
  });

  it("renders at every chip and in metric", () => {
    for (const factor of [0.5, 1, 1.5, 2, 3]) {
      const r = render(input, { mode: "factor", factor }, "metric", { pans: [...SAMPLE_PANS] });
      expect(r.ok).toBe(true);
    }
  });

  it("scales the eggs by count and the flour to grams", () => {
    const r = render(input, { mode: "factor", factor: 2 }, "metric", { pans: [...SAMPLE_PANS] });
    if (!r.ok) throw new Error("render failed");
    expect(r.ingredients[0].amount).toBe("360 g"); // 1½ cups flour, doubled, at 120 g/cup
    expect(r.ingredients[3].amount).toBe("4 eggs");
  });
});
