// Rule 15 (docs/design.md §5): numbers in step text.
import { describe, expect, it } from "vitest";
import { flour, ing, IN, milk, PAN_9_ROUND, PAN_9X13, recipe } from "./fixtures";
import { render } from "./render";
import type { IngredientInput, Pan, RenderInput, ScaleState } from "./schemas";
import { mentionsTime, renderStep, type StepSegment } from "./steps";
import type { UnitSystem } from "./units";

const x = (factor: number): ScaleState => ({ mode: "factor", factor });
const NONE: ScaleState = { mode: "none" };

const brownSugar = (q: number) => ing({ name: "brown sugar", quantity: q, unitCode: "cup", densityGPerMl: 0.93 });
const salt = ing({ name: "salt", quantity: 1, unitCode: "tsp", rule: "fixed" });

/** Render one step of a recipe with the given lines (default: 2 cups flour, 1 cup milk). */
function step(
  text: string,
  scale: ScaleState,
  units: UnitSystem = "us",
  lines: IngredientInput[] = [flour(2), milk(1)],
  p: Partial<RenderInput> = {},
  pans: Pan[] = [],
): StepSegment[] {
  const r = render(recipe(lines, { steps: [text], ...p }), scale, units, { pans });
  if (!r.ok) throw new Error(r.error);
  return r.steps[0];
}

/** The step as the page would read it with every rewrite applied. */
function read(segs: StepSegment[]): string {
  return segs
    .map((s) =>
      s.kind === "text" ? s.text
      : s.kind === "amount" ? `[${s.text}]`
      : s.kind === "temperature" ? `${s.text} (${s.converted})`
      : `{${s.article ? `${s.article} ` : ""}PAN ${s.noun}}`,
    )
    .join("");
}

describe("the original view (rule 9)", () => {
  it("is one text segment, exactly as written", () => {
    const text = "Heat the oven to 350°F. Whisk in 2 cups flour and bake 45 minutes.";
    expect(step(text, NONE)).toEqual([{ kind: "text", text }]);
  });

  it("an empty step has no segments", () => {
    expect(step("", x(2))).toEqual([]);
  });

  it("a recipe without steps renders none", () => {
    const r = render(recipe([flour(1)]), x(2), "us");
    expect(r.ok && r.steps).toEqual([]);
  });
});

describe("amounts with a unit", () => {
  it("scale like the list", () => {
    expect(read(step("Whisk in 2 cups flour until smooth.", x(2)))).toBe("Whisk in [4 cups] flour until smooth.");
  });

  it("keep the amount as written for 'orig.'", () => {
    const segs = step("Whisk in 1 1/2 cups flour.", x(2));
    expect(segs[1]).toEqual({ kind: "amount", text: "3 cups", original: "1 1/2 cups" });
  });

  it("read every way an amount is typed", () => {
    expect(read(step("Add 1½ cups milk.", x(2)))).toBe("Add [3 cups] milk.");
    expect(read(step("Add 1-1/2 cups milk.", x(2)))).toBe("Add [3 cups] milk.");
    expect(read(step("Add 1/2 cup milk.", x(2)))).toBe("Add [1 cup] milk.");
    expect(read(step("Add .5 cup milk.", x(2)))).toBe("Add [1 cup] milk.");
    expect(read(step("Add 100g butter.", x(2), "metric"))).toBe("Add [200 g] butter.");
    expect(read(step("Add 100g butter.", x(2)))).toBe("Add [7 oz] butter.");
    expect(read(step("Add 2 tablespoons milk.", x(2)))).toBe("Add [¼ cup] milk.");
  });

  it("ranges scale both ends", () => {
    expect(read(step("Add 1-2 tbsp milk.", x(1.5)))).toBe("Add [1½–3 tbsp] milk.");
    expect(read(step("Add 2 to 3 cups flour.", x(2)))).toBe("Add [4–6 cups] flour.");
  });

  it("use the named line's density in Metric, as the list does", () => {
    expect(read(step("Whisk in 1 cup flour.", NONE, "metric"))).toBe("Whisk in [120 g] flour.");
    expect(read(step("Whisk in 1 cup of the flour.", NONE, "metric"))).toBe("Whisk in [120 g] of the flour.");
  });

  it("without a named line, convert within the dimension only", () => {
    expect(read(step("Add 1 cup water.", NONE, "metric"))).toBe("Add [235 ml] water.");
  });

  it("find a line by its name's last word, and plurals", () => {
    const lines = [brownSugar(1), ing({ name: "carrot", quantity: 2 })];
    expect(read(step("Beat in 1 cup sugar.", NONE, "metric", lines))).toBe("Beat in [220 g] sugar.");
    expect(read(step("Add 2 cups carrots.", x(2), "us", lines))).toBe("Add [4 cups] carrots.");
  });

  it("the line named first wins", () => {
    const lines = [ing({ name: "butter", quantity: 4, unitCode: "tbsp", rule: "fixed" }), brownSugar(1)];
    expect(read(step("Melt 2 tbsp butter and sugar.", x(2), "us", lines))).toBe("Melt 2 tbsp butter and sugar.");
  });

  it("each amount finds its own line, not a later one in the sentence", () => {
    // a whole name later in the sentence ("salt") used to beat a last word right after the amount ("flour")
    const lines = [flour(2), brownSugar(1), ing({ name: "salt", quantity: 1, unitCode: "tsp" })];
    expect(read(step("Whisk 1 1/2 cups flour with 1/2 cup sugar and 1 tsp salt.", NONE, "metric", lines))).toBe(
      "Whisk [180 g] flour with [110 g] sugar and 1 tsp salt.", // spoons stay spoons (rule 16),
    );
  });

  it("stop looking at the next amount or a joining word", () => {
    const lines = [flour(1), salt];
    expect(read(step("Add 2 cups water and salt.", x(2), "us", lines))).toBe("Add [4 cups] water and salt.");
    expect(read(step("Add 2 cups water 1 tsp salt.", x(2), "us", lines))).toBe("Add [4 cups] water 1 tsp salt.");
  });

  it("at the same place, the longer name wins", () => {
    const lines = [
      ing({ name: "cream", quantity: 1, unitCode: "cup", rule: "fixed" }),
      ing({ name: "cream cheese", quantity: 1, unitCode: "cup" }),
    ];
    expect(read(step("Beat 1 cup cream cheese.", x(2), "us", lines))).toBe("Beat [2 cups] cream cheese.");
    expect(read(step("Whip 1 cup cream.", x(2), "us", lines))).toBe("Whip 1 cup cream.");
  });

  it("a line with no name names nothing", () => {
    expect(read(step("Add 1 cup water.", x(2), "us", [ing({ name: " ", quantity: 1, unitCode: "cup", rule: "fixed" })]))).toBe(
      "Add [2 cups] water.",
    );
  });

  it("a number that isn't one stays text", () => {
    expect(step("Add 1/0 cup milk.", x(2))).toEqual([{ kind: "text", text: "Add 1/0 cup milk." }]);
  });

  it("look only up to the next punctuation", () => {
    const lines = [ing({ name: "salt", quantity: 1, unitCode: "tsp", rule: "fixed" })];
    expect(read(step("Add 2 cups water, then the salt.", x(2), "us", lines))).toBe("Add [4 cups] water, then the salt.");
  });

  it("a fixed line's amount stays as written", () => {
    expect(step("Season with 1 tsp salt.", x(2), "us", [flour(1), salt])).toEqual([
      { kind: "text", text: "Season with 1 tsp salt." },
    ]);
  });

  it("a fixed line still converts units", () => {
    const stock = ing({ name: "stock", quantity: 1, unitCode: "cup", rule: "fixed" });
    expect(read(step("Pour in 1 cup stock.", x(2), "metric", [flour(1), stock]))).toBe("Pour in [235 ml] stock.");
  });

  it("spoons stay spoons in Metric (rule 16)", () => {
    expect(read(step("Season with 1 tsp salt.", NONE, "metric", [flour(1), salt]))).toBe("Season with 1 tsp salt.");
    expect(read(step("Stir in 1 tbsp milk.", x(2), "metric"))).toBe("Stir in [2 tbsp] milk.");
  });

  it("hyphenated sizes are not amounts", () => {
    const text = "Use a 2-quart saucepan and an 8-ounce package.";
    expect(step(text, x(2))).toEqual([{ kind: "text", text }]);
  });

  it("one-letter units are not read", () => {
    const text = "Add 2 c flour and 1 T milk and 1 t salt.";
    expect(step(text, x(2))).toEqual([{ kind: "text", text }]);
  });

  it("a number inside a word or a decimal is not an amount", () => {
    const text = "Use the 1.5 cups trick from step2 cups.";
    expect(read(step(text, x(2)))).toBe("Use the [3 cups] trick from step2 cups.");
  });

  it("a dotted unit leaves the full stop alone", () => {
    expect(read(step("Add 1 tsp. Stir.", x(2)))).toBe("Add [2 tsp]. Stir.");
  });

  it("times, counts that name no line and vague amounts stay as written", () => {
    const text = "Bake 45 minutes. Divide into 12 balls. Keep a cup of the water and half the purée. Add 1 egg plus 1 yolk.";
    expect(step(text, x(2))).toEqual([{ kind: "text", text }]);
  });

  it("an amount that comes out as written stays text", () => {
    // 1 cup × 1.01 snaps to 1 cup
    expect(step("Add 1 cup flour.", x(1.01))).toEqual([{ kind: "text", text: "Add 1 cup flour." }]);
  });
});

describe("counts that name a line", () => {
  const eggs = ing({ name: "large eggs", quantity: 6, rule: "count_round", isEgg: true, eachG: 50 });
  const onion = ing({ name: "onion", quantity: 1 });
  const lines = [flour(2), eggs, onion];

  it("scale and round like the line", () => {
    expect(read(step("Add 3 of the eggs and mix.", x(2), "us", lines))).toBe("Add [6] of the eggs and mix.");
    expect(read(step("Add 3 of the eggs and mix.", x(1.5), "us", lines))).toBe("Add [5] of the eggs and mix."); // 4.5 → 5
    expect(step("Add 3 of the eggs.", x(2), "us", lines)[1]).toEqual({ kind: "amount", text: "6", original: "3" });
  });

  it("take the name along when it follows the number, so its plural follows the count", () => {
    expect(step("Beat in 2 eggs.", x(0.5), "us", lines)[1]).toEqual({ kind: "amount", text: "1 egg", original: "2 eggs" });
    expect(read(step("Beat in 1 egg.", x(3), "us", lines))).toBe("Beat in [3 eggs].");
    expect(read(step("Chop 1 onion.", x(2), "us", lines))).toBe("Chop [2 onions].");
    expect(read(step("Add 2 large eggs.", x(2), "us", lines))).toBe("Add [4 large eggs].");
  });

  it("allow at most two words between the number and the name", () => {
    expect(read(step("Add 2 very large fresh eggs.", x(2), "us", lines))).toBe("Add 2 very large fresh eggs.");
  });

  it("fractions are proportions, and fixed lines don't scale", () => {
    const filling = ing({ name: "filling", quantity: 1, rule: "fixed" });
    const text = "Spread 2/3 of the eggs, then 1 filling.";
    expect(step(text, x(2), "us", [...lines, filling])).toEqual([{ kind: "text", text }]);
  });

  it("a count that comes out the same stays text", () => {
    expect(step("Beat in 1 egg.", x(1.2), "us", lines)).toEqual([{ kind: "text", text: "Beat in 1 egg." }]);
  });

  it("a number with a unit is an amount, not a count", () => {
    expect(read(step("Add 2 cups flour.", x(2), "us", lines))).toBe("Add [4 cups] flour.");
  });
});

describe("plurals", () => {
  const lines = (name: string) => [ing({ name, quantity: 2 })];
  it.each([
    ["berries", 0.5, "Add 2 berries.", "Add [1 berry]."],
    ["berry", 2, "Add 1 berry.", "Add [2 berries]."],
    ["tomatoes", 0.5, "Add 2 tomatoes.", "Add [1 tomato]."],
    ["tomato", 2, "Add 1 tomato.", "Add [2 tomatoes]."],
    ["peach", 2, "Add 1 peach.", "Add [2 peaches]."],
    ["glass", 2, "Use 1 glass.", "Use [2 glasses]."],
    ["dates", 2, "Add 2 dates.", "Add [4 dates]."],
    ["fish", 0.5, "Add 2 fish.", "Add [1 fish]."],
  ])("%s ×%s", (name, f, text, expected) => {
    expect(read(step(text, x(f), "us", lines(name)))).toBe(expected);
  });
});

describe("temperatures", () => {
  it("keep the written value and add the conversion in the other system", () => {
    expect(read(step("Heat the oven to 350°F.", NONE, "metric"))).toBe("Heat the oven to 350°F (175 °C).");
    expect(read(step("Heat the oven to 180 °C.", NONE, "us", [ing({ name: "flour", quantity: 100, unitCode: "g" })]))).toBe(
      "Heat the oven to 180 °C (355 °F).",
    );
  });

  it("read the common spellings", () => {
    for (const t of ["350°F", "350 °F", "350º F", "350 degrees F", "350 degrees Fahrenheit", "350F", "350 F", "350f"]) {
      expect(step(`Bake at ${t}.`, NONE, "metric")[1]).toEqual({ kind: "temperature", text: t, converted: "175 °C" });
    }
  });

  it("read a lowercase c, as imported recipes write it", () => {
    const metric = [ing({ name: "flour", quantity: 100, unitCode: "g" })];
    expect(read(step("Start by pre-heating your oven to 180c.", NONE, "us", metric))).toBe("Start by pre-heating your oven to 180c (355 °F).");
  });

  it("can end the step", () => {
    expect(step("Bake at 350°F", NONE, "metric")).toEqual([
      { kind: "text", text: "Bake at " },
      { kind: "temperature", text: "350°F", converted: "175 °C" },
    ]);
  });

  it("are never scaled, and need no conversion in their own system", () => {
    expect(step("Bake at 350°F.", x(2))).toEqual([{ kind: "text", text: "Bake at 350°F." }]);
  });

  it("a bare degree sign or a short number with no degree sign is not read", () => {
    const text = "Bake at 350°. Cut into 12 C-shapes.";
    expect(step(text, NONE, "metric")).toEqual([{ kind: "text", text }]);
  });
});

describe("pans (pan mode only)", () => {
  const PAN_8_ROUND: Pan = { ...PAN_9_ROUND, id: "44444444-0000-0000-0000-000000000008", diameterCm: 8 * IN };
  const toPan = (target: Pan): ScaleState => ({ mode: "pan", targetPanId: target.id, useDepth: false });
  const panStep = (text: string, source: Pan = PAN_9_ROUND, target: Pan = PAN_9X13) =>
    step(text, toPan(target), "us", [flour(2)], { pan: source }, [target]);

  it("a size that matches the recipe's pan becomes a pan segment, with its article", () => {
    const segs = panStep("Oil a 9-inch round pan.");
    expect(segs[1]).toEqual({ kind: "pan", text: "a 9-inch round pan", article: "a", noun: "pan" });
    expect(read(segs)).toBe("Oil {a PAN pan}.");
  });

  it("reads the common spellings", () => {
    expect(read(panStep("Line a 23 cm springform tin."))).toBe("Line {a PAN tin}.");
    expect(read(panStep('Grease a 9" cake pan.'))).toBe("Grease {a PAN pan}.");
    expect(read(panStep("Divide between two 9-inch pans."))).toBe("Divide between two {PAN pans}.");
    expect(read(panStep("An 9 in. round pan works.", PAN_9_ROUND, PAN_8_ROUND))).toBe("{An PAN pan} works.");
    expect(read(panStep("Pour into a 9x13-inch baking dish.", PAN_9X13, PAN_9_ROUND))).toBe("Pour into {a PAN dish}.");
    expect(read(panStep("Pour into a 13 × 9 in pan.", PAN_9X13, PAN_9_ROUND))).toBe("Pour into {a PAN pan}.");
  });

  it("a square pan matches one number", () => {
    const square: Pan = { ...PAN_9X13, id: "55555555-0000-0000-0000-000000000008", shape: "square", widthCm: 8 * IN, lengthCm: 8 * IN };
    expect(read(panStep("Line an 8-inch square pan.", square, PAN_9X13))).toBe("Line {an PAN pan}.");
  });

  it("other sizes stay text", () => {
    const text = "Brown the chicken in a 12-inch skillet, then use a 9x13 pan.";
    expect(panStep(text)).toEqual([{ kind: "text", text }]);
  });

  it("outside pan mode, or with the same pan, the size stays text", () => {
    const text = "Oil a 9-inch round pan.";
    expect(step(text, x(2), "us", [flour(2)], { pan: PAN_9_ROUND })).toEqual([{ kind: "text", text }]);
    expect(panStep(text, PAN_9_ROUND, PAN_9_ROUND)).toEqual([{ kind: "text", text }]);
  });

  it("amounts scale by the pan factor alongside", () => {
    // 9 in round → 9×13: 1.84×
    expect(read(panStep("Oil a 9-inch round pan and add 1 cup flour."))).toBe("Oil {a PAN pan} and add [1¾ cups] flour.");
  });
});

describe("renderStep without a recipe pan", () => {
  it("never makes a pan segment", () => {
    const text = "Oil a 9-inch round pan.";
    const segs = renderStep(text, { recipe: recipe([]), factor: 2, units: "us", original: false, panMode: true });
    expect(segs).toEqual([{ kind: "text", text }]);
  });
});

describe("mentionsTime", () => {
  it.each([
    ["Bake 45 minutes.", true],
    ["Simmer for 3 min.", true],
    ["Chill at least 4 hours.", true],
    ["Rest 1-2 hrs.", true],
    ["Bake until set.", false],
    ["Add 2 cups flour.", false],
  ])("%s → %s", (text, expected) => {
    expect(mentionsTime(text)).toBe(expected);
  });
});
