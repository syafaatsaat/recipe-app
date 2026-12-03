// The public demo's recipes (doc §3.13), as plain data. `scripts/seed-demo.ts` turns them
// into drafts and links each line to the catalog by name; `lib/demo/sample.ts` renders the
// first one on the landing page. Pure: no I/O.
import type { UnitCode } from "@/lib/culinary";

export interface DemoLine {
  quantity?: number;
  unit?: UnitCode;
  name: string;
  preparation?: string;
  note?: string;
  optional?: boolean;
}

export interface DemoRecipe {
  title: string;
  description: string | null;
  yieldQty: number | null;
  yieldUnit: string | null;
  /** a preset pan's label (supabase/seed.sql), or null */
  pan: string | null;
  prepMin: number | null;
  cookMin: number | null;
  ovenF: number | null;
  sections: { title: string | null; lines: DemoLine[] }[];
  steps: string[];
  /** cover photo in supabase/demo/photos/ (without .full.jpg / .thumb.jpg), and its alt text */
  photo: { file: string; alt: string } | null;
}

export const DEMO_RECIPES: readonly DemoRecipe[] = [
  {
    title: "Butterscotch cake",
    description: "A soft brown-sugar sponge under a thick layer of homemade butterscotch.",
    yieldQty: 10,
    yieldUnit: "slices",
    pan: "9 in round",
    prepMin: 20,
    cookMin: 30,
    ovenF: 350,
    sections: [
      {
        title: "Cake",
        lines: [
          { quantity: 1.5, unit: "cup", name: "all-purpose flour" },
          { quantity: 1, unit: "cup", name: "brown sugar", preparation: "packed" },
          { quantity: 0.5, unit: "cup", name: "unsalted butter", preparation: "softened" },
          { quantity: 2, name: "eggs" },
          { quantity: 0.5, unit: "cup", name: "milk" },
          { quantity: 1.5, unit: "tsp", name: "baking powder" },
          { quantity: 0.25, unit: "tsp", name: "salt" },
          { quantity: 1, unit: "tsp", name: "vanilla extract" },
        ],
      },
      {
        title: "Butterscotch",
        lines: [
          { quantity: 0.5, unit: "cup", name: "brown sugar", preparation: "packed" },
          { quantity: 4, unit: "tbsp", name: "unsalted butter" },
          { quantity: 0.5, unit: "cup", name: "heavy cream" },
          { quantity: 0.125, unit: "tsp", name: "salt" },
        ],
      },
    ],
    steps: [
      "Heat the oven. Butter and line the pan.",
      "Beat the butter and brown sugar until fluffy, then beat in the eggs one at a time and the vanilla.",
      "Fold in the flour, baking powder and salt, then the milk. Bake until a skewer comes out clean, and cool.",
      "For the butterscotch, melt the butter and sugar, stir in the cream and salt, and simmer until thick. Cool, then spread it over the cake.",
    ],
    photo: { file: "butterscotch_cake", alt: "Butterscotch cake with a glossy caramel top" },
  },
  {
    title: "Red velvet cake",
    description: "Two layers with cream cheese frosting. Bake in two 8 in rounds; the amounts are for both.",
    yieldQty: 12,
    yieldUnit: "slices",
    pan: "8 in round",
    prepMin: 30,
    cookMin: 30,
    ovenF: 350,
    sections: [
      {
        title: "Cake",
        lines: [
          { quantity: 2.5, unit: "cup", name: "all-purpose flour" },
          { quantity: 1.5, unit: "cup", name: "granulated sugar" },
          { quantity: 1, unit: "tbsp", name: "cocoa powder" },
          { quantity: 1, unit: "tsp", name: "baking soda" },
          { quantity: 1, unit: "tsp", name: "salt" },
          { quantity: 1.5, unit: "cup", name: "vegetable oil" },
          { quantity: 1, unit: "cup", name: "buttermilk" },
          { quantity: 2, name: "eggs" },
          { quantity: 2, unit: "tbsp", name: "red food colouring" },
          { quantity: 1, unit: "tsp", name: "white vinegar" },
          { quantity: 1, unit: "tsp", name: "vanilla extract" },
        ],
      },
      {
        title: "Frosting",
        lines: [
          { quantity: 8, unit: "oz", name: "cream cheese", preparation: "softened" },
          { quantity: 0.5, unit: "cup", name: "unsalted butter", preparation: "softened" },
          { quantity: 4, unit: "cup", name: "powdered sugar" },
          { quantity: 1, unit: "tsp", name: "vanilla extract" },
        ],
      },
    ],
    steps: [
      "Heat the oven. Grease and line both pans.",
      "Whisk the flour, sugar, cocoa, baking soda and salt. In another bowl whisk the oil, buttermilk, eggs, colouring, vinegar and vanilla.",
      "Stir the wet into the dry until smooth, divide between the pans and bake until springy. Cool completely.",
      "Beat the cream cheese and butter, then the powdered sugar and vanilla. Sandwich and cover the layers.",
    ],
    photo: { file: "red_velvet_cake", alt: "A slice of red velvet cake with white frosting" },
  },
  {
    title: "Mango mousse cake",
    description: "No-bake: a biscuit base and a light mango mousse, set in a 6 in ring.",
    yieldQty: 8,
    yieldUnit: "slices",
    pan: null,
    prepMin: 40,
    cookMin: null,
    ovenF: null,
    sections: [
      {
        title: "Base",
        lines: [
          { quantity: 1, unit: "cup", name: "graham cracker crumbs" },
          { quantity: 4, unit: "tbsp", name: "unsalted butter", preparation: "melted" },
          { quantity: 1, unit: "tbsp", name: "granulated sugar" },
        ],
      },
      {
        title: "Mousse",
        lines: [
          { quantity: 2, unit: "cup", name: "mango purée" },
          { quantity: 0.5, unit: "cup", name: "granulated sugar" },
          { quantity: 1, unit: "tbsp", name: "powdered gelatin" },
          { quantity: 3, unit: "tbsp", name: "water" },
          { quantity: 1.25, unit: "cup", name: "heavy cream" },
        ],
      },
      { title: "Topping", lines: [{ quantity: 1, name: "mango", preparation: "diced" }] },
    ],
    steps: [
      "Mix the crumbs, butter and sugar, press into the ring and chill.",
      "Sprinkle the gelatin over the water. Warm half the purée with the sugar, stir in the gelatin until it dissolves, then add the rest of the purée.",
      "Whip the cream to soft peaks and fold it into the cooled mango.",
      "Pour over the base and chill until set, at least 4 hours. Top with the diced mango.",
    ],
    photo: { file: "mango_mousse_cake", alt: "Mango mousse cake topped with diced mango" },
  },
  {
    title: "Chicken alfredo pasta",
    description: null,
    yieldQty: 4,
    yieldUnit: "servings",
    pan: null,
    prepMin: 10,
    cookMin: 25,
    ovenF: null,
    sections: [
      {
        title: null,
        lines: [
          { quantity: 12, unit: "oz", name: "penne" },
          { quantity: 1, unit: "lb", name: "chicken breast", preparation: "sliced" },
          { quantity: 1, unit: "tbsp", name: "olive oil" },
          { quantity: 4, unit: "tbsp", name: "unsalted butter" },
          { quantity: 8, unit: "oz", name: "mushrooms", preparation: "sliced" },
          { quantity: 3, name: "garlic cloves", preparation: "minced" },
          { quantity: 1.5, unit: "cup", name: "heavy cream" },
          { quantity: 1, unit: "cup", name: "parmesan", preparation: "grated" },
          { name: "salt and black pepper" },
          { name: "parsley", preparation: "chopped", optional: true },
        ],
      },
    ],
    steps: [
      "Cook the penne in salted water until just tender. Keep a cup of the water.",
      "Season the chicken and brown it in the oil until cooked through. Set aside.",
      "Melt the butter in the same pan and brown the mushrooms. Add the garlic, then add the cream and simmer for 3 minutes. Stir in the parmesan.",
      "Toss in the pasta and chicken, loosening with pasta water. Season and top with parsley.",
    ],
    photo: { file: "chicken_alfredo_pasta", alt: "Penne with mushrooms in a creamy alfredo sauce" },
  },
  {
    title: "Alfredo pizza",
    description: "A white pizza with a garlic cream sauce, for a 12 in pan.",
    yieldQty: 1,
    yieldUnit: "pizza",
    pan: null,
    prepMin: 20,
    cookMin: 15,
    ovenF: 475,
    sections: [
      {
        title: "Sauce",
        lines: [
          { quantity: 2, unit: "tbsp", name: "unsalted butter" },
          { quantity: 2, name: "garlic cloves", preparation: "minced" },
          { quantity: 2, unit: "tbsp", name: "all-purpose flour" },
          { quantity: 1, unit: "cup", name: "milk" },
          { quantity: 0.5, unit: "cup", name: "parmesan", preparation: "grated" },
        ],
      },
      {
        title: "Pizza",
        lines: [
          { quantity: 1, unit: "lb", name: "pizza dough" },
          { quantity: 1.5, unit: "cup", name: "mozzarella", preparation: "shredded" },
          { quantity: 1, unit: "cup", name: "cooked chicken", preparation: "shredded", optional: true },
        ],
      },
    ],
    steps: [
      "Heat the oven as high as it goes, with the pan inside.",
      "Melt the butter, soften the garlic, stir in the flour, then whisk in the milk and simmer until thick. Stir in the parmesan.",
      "Stretch the dough into the pan, spread the sauce, then add the mozzarella and chicken.",
      "Bake until the crust is browned and the cheese bubbles.",
    ],
    photo: { file: "alfredo_pizza", alt: "A white pizza with melted mozzarella" },
  },
  {
    title: "Fudgy cocoa brownies",
    description: null,
    yieldQty: 16,
    yieldUnit: "squares",
    pan: "8×8 in square",
    prepMin: 15,
    cookMin: 25,
    ovenF: 350,
    sections: [
      {
        title: null,
        lines: [
          { quantity: 10, unit: "tbsp", name: "unsalted butter", preparation: "melted" },
          { quantity: 1.25, unit: "cup", name: "granulated sugar" },
          { quantity: 2, name: "eggs" },
          { quantity: 1, unit: "tsp", name: "vanilla extract" },
          { quantity: 0.75, unit: "cup", name: "cocoa powder" },
          { quantity: 0.5, unit: "cup", name: "all-purpose flour" },
          { quantity: 0.5, unit: "tsp", name: "baking powder" },
          { quantity: 0.25, unit: "tsp", name: "salt" },
          { name: "flaky salt", preparation: "for the top" },
        ],
      },
    ],
    steps: ["Heat the oven. Line the pan with baking paper.", "Mix, spread in the pan and bake until just set."],
    photo: null,
  },
];
