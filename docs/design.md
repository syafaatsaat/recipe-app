# Recipe App: Tech Stack & Data Schema (v1 draft)

## 1. Stack (decision)

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js (App Router) + TypeScript** | One codebase and one deploy for UI and backend. Route handlers and server actions run the scraper server-side, which solves CORS. It is the stack a portfolio reviewer recognizes. |
| Hosting | **Vercel Hobby** (free) | Zero-config deploys and preview URL per PR. Hobby is non-commercial only, which is fine for a portfolio. |
| DB + Auth + Files | **Supabase free tier** (Postgres, Auth, Storage) | Relational data (recipes→ingredients→units→pans) needs SQL. You get one vendor for three needs. Row Level Security handles per-user ownership. Built-in full-text search covers search/filter later. |
| Migrations | **Raw SQL in `supabase/migrations/`** (Supabase CLI) | The single source of truth for tables, constraints, RLS policies and triggers. These all need Postgres/Supabase features (auth schema, `security definer` triggers, policies) that ORM migration tools handle badly. Applied locally with `supabase db reset` and tested with pgTAP (`supabase test db`). |
| ORM | **Drizzle**, for typed queries only | SQL-shaped and typed, with no heavy runtime. `db/schema.ts` is *generated* from the DB (`pnpm db:pull`), and `db/relations.ts` is hand-written because introspection mis-joins composite FKs. Never use `drizzle-kit generate/push`. **Drizzle connects as `postgres`, which bypasses RLS**, so user-scoped queries must go through `db/withUser.ts` (sets role `authenticated` and the JWT claims per transaction). |
| Validation | **Zod** | One schema shared by forms, API inputs and LLM structured output. |
| UI | **Tailwind + shadcn/ui** | Fast and good-looking, and you own the components. |
| Scraping | `fetch` + **cheerio** in a route handler | Order: JSON-LD `Recipe`, then microdata/RDFa, then an LLM fallback (Claude Haiku, currently `claude-haiku-5-5`, structured output against the Zod schema). Cache raw HTML/JSON-LD per URL. |
| Ingredient line parsing | Own regex/lexicon parser, LLM fallback when confidence is low | JSON-LD gives you *strings* (`"1 ½ cups flour, sifted"`), not structure. This parser is the real work of the import feature. |
| Domain logic | Pure TS module `lib/culinary/` (units, density, scaling, rounding, pans) | Runs on both client and server, with no I/O, so it's 100% unit-testable. This is the most portfolio-worthy code in the project, so make it well tested. |
| Tests | **Vitest** (domain), **Playwright** (2–3 e2e flows) | |

**Rejected:**
- Separate FastAPI/Express backend: two deploys, CORS config, no benefit at this scale.
- MongoDB/Firebase: your data is relational, and shopping-list aggregation and logs want joins.
- Pure SPA + serverless scraper: same thing with more moving parts.

**Gotchas to plan for now:**
- **Supabase free projects pause after 1 week of inactivity** (verified). A dead demo link is bad for a portfolio. Add a daily keep-alive query. Vercel Cron on Hobby allows exactly this: at most once a day, fired anywhere within the scheduled hour.
- **Vercel function timeout:** Hobby is 300 s, as both default and maximum (verified, with Fluid compute). That's no longer tight, but still put a hard timeout (~20 s) on each outbound fetch/LLM call so a hung site can't hold a request for 5 minutes. Don't chain retries in-request.
- **Supabase image transforms are paid (Pro and up)** (verified). Resize client-side before upload (2 sizes: 1600px and 400px, WebP).
- **Some sites block or Cloudflare-challenge server fetches.** Show "couldn't import, paste the text instead" and send the pasted text through the same parser/LLM path. This is also how you get "create your own recipe from text" for free.
- **Importing fetches URLs that users type (SSRF).** `lib/import/url-guard.ts` and `lib/fetch-page.ts`: http(s) only, ports 80/443, no credentials, no localhost/.local/.internal or single-label names; every DNS answer must be public (private, loopback, link-local, CGNAT, multicast and IPv4-mapped forms are refused); redirects followed by hand (max 5, each hop re-checked); 20 s, 3 MB, HTML only; a generic User-Agent; 30 imports per user per hour. `IMPORT_ALLOW_HOSTS` (e2e fixture server) is ignored in production. **Known gap:** DNS rebinding, since `fetch` resolves the name again after our check. Closing it means pinning the checked address with an undici dispatcher; accepted for now (M5).
- **Imported images:** store the source URL and don't re-host by default (copyright plus storage quota). They're shown linked from the source (§3.12). User photos go to Storage.

## 2. Corrections to the plan

- **"Non-linear scaling for eggs/salt/spices" is mostly wrong as stated.** Salt and spices scale linearly in practice. What's actually needed is (a) **rounding rules** (eggs to whole counts) and (b) **flags**, not silent fudging. The only real non-linear cases are **leavening across large pan or depth changes** and **bake time**. So: scale everything linearly, apply a per-ingredient *rounding/presentation rule*, and show a warning for leavening when the factor is >2× or <0.5×. Silent "smart" adjustment you can't explain is a bug magnet and is impossible to test against a ground truth.
- **Pan scaling by area assumes the same depth.** A 9×13 at 2" deep vs a 9" round at 1.5" is a volume question. Use area by default and switch to volume when both depths are known. Bundt and muffin pans aren't area problems at all (use volume or cup count).
- **Two different "originals" exist.** Keep them distinct in the UI:
  1. **Reset scaling**: factor = 1, units = source system. This is pure view state and touches nothing in the DB.
  2. **Revert edits**: restore an earlier *version* of the recipe after manual edits. This uses version history.
  
  If you conflate these, you'll either mutate stored quantities when scaling (wrong) or lose import fidelity on edit (wrong).
- **Never persist scaled quantities.** Scaling is a pure function at render: `render(baseRecipe, scaleState)`. The stored recipe is always the base, so "keep originals" is automatic.

## 3. Core modelling decisions

1. **Store quantities as entered** (`quantity` + `unit_code` in the source unit) and convert at render. You don't store a canonical copy, because it's derivable and drifts on edit.
2. **Units are a TS constant, not a DB table.** They're static and code-owned. The DB stores `unit_code text` with a CHECK constraint. Densities live in the DB because they're data that grows.
3. **Base dimensions:** volume in **ml**, mass in **g**, length in **cm**. Display converts to the chosen system.
4. **`raw_text` is kept on every imported ingredient line.** The parser will be wrong sometimes, and the user needs to see the source while fixing it.
5. **Scale state lives in the URL** (`?mode=pan&pan=9x13&units=metric`). It's shareable, survives refresh, and needs no table. It only gets persisted in cook logs.
6. **"Stick" of butter is converted at parse time to oz** (decided 2026-11-25). `stick`/`sticks` before butter or margarine becomes `4 oz` per stick ("1½ sticks butter" → 6 oz), stored as `unit_code = 'oz'`, with `raw_text` keeping the original words. It is **not** a `UNIT_CODES` entry, so there's no schema change. Before any other ingredient, "stick" is an unknown unit: low confidence, flagged on the review screen. Because oz is mass, the US view shows oz/lb (rule 3) and Metric shows grams with no density needed: 4 oz → **115 g**, 8 oz → 225 g (checked against `render()`). Built in M5 with a parser test.
7. **Users can add their own ingredients** (decided 2026-11-25). When a line doesn't match the catalog, the editor and import review offer "Add to my ingredients": an `ingredients` row with the user's `owner_id` (already allowed by schema and RLS). Density is optional. The form asks for "weight of 1 cup in grams", the friendlier question, and stores `g ÷ 236.588` as `density_g_per_ml`. Without a density the line still scales and converts within its own dimension, but never volume↔mass. Built in M3 (editor) and M5 (import review).
8. **Auth: email + password** (decided 2026-11-25; easy to test, and the public demo account is just a known login). Supabase Auth via `@supabase/ssr`:
   - `proxy.ts` (Next 16's renamed middleware) refreshes the session cookie on every request with `getClaims()` and does optimistic redirects only, for page loads (GET/HEAD). Server Actions are never redirected there: they expect an RSC reply, so they check the user themselves and use `redirect("/login")`.
   - **The security boundary is `lib/auth.ts`** (`getUser()` / `requireUserId()`, which verify the JWT with `getClaims()`; never `getSession()` on the server) **plus RLS**. Every page, Server Action and route that touches user data calls it.
   - `getUser()` calls `await connection()` first: `getClaims()` reads the clock, which Next forbids while prerendering.
   - A session can outlive its account (a deleted user, or locally `pnpm db:reset`): `getClaims()` checks the token's signature, not the database. The first write then fails on an `owner_id` foreign key; actions catch that (`isMissingAccount`), sign out and send the visitor to `/login?error=gone`.
   - Email links (sign-up confirmation, password reset) land on `/auth/confirm`, which accepts both the PKCE `?code=` and the `?token_hash=&type=` styles.
9. **"Pinch", "dash", "to taste" and "as needed" have no amount** (decided 2026-11-26). The parser stores them like a to-taste line: `quantity` null, with the word kept in `note` ("pinch flaky salt"). They never scale or convert. There's no `pinch` unit, so `UNIT_CODES` and the `unit_code` CHECK are unchanged.
10. **The oven temperature keeps the unit it was entered in** (decided 2026-11-26, after a recipe entered at 180 °C showed as 355 °F because its ingredients were in cups). `oven_temp_c` stays the canonical value; `oven_temp_unit` ('F'/'C', null for recipes saved before) records what was typed, and the draft carries it as `ovenUnit` (defaults to null, so v1 snapshots still read). The recipe page shows it as entered, adding the conversion in brackets when the page shows the other unit system: "180 °C (355 °F)" in a US view, "180 °C" in Metric. Conversions round to 5°; the entered value is shown exactly (°F to the degree). The editor reopens in the entered unit; imports record the unit the method used.
11. **The LLM fallback reads; it never decides** (decided 2026-11-26, M5b). Claude Haiku (`claude-haiku-5-5`) runs only when `ANTHROPIC_API_KEY` is set; without it imports behave as in M5.
   - **When:** a link whose page has no JSON-LD or microdata (saved as `method = 'llm'`, always reviewed), and the flagged lines of any import (at most 40, one call, during the import action, never on page view).
   - **Suggestions, not rewrites:** an AI reading of a flagged line is stored in `raw_payload.lineHints` and offered on the review as "AI suggests…" with **Use this**; the parser's reading stays the default and the line stays flagged until tapped.
   - **Checked, not trusted:** output is Zod-validated, units must be known codes, quantities finite and ≤ `MAX_QUANTITY`; every extracted ingredient line must appear in the page text (invented or injected lines are dropped), steps need most of their words in the page. Page text is sent as untrusted data; the model has no tools.
   - **Cost:** thinking off, effort `low`, 20 s timeout, no retries in-request; at most 20 AI calls per user per day and **500 a day across all users** (a ceiling on the bill however many accounts sign up; past either, imports work as in M5), counted from `llm_calls` (one row per call with its token counts; owners can read theirs but not write them, because `import_jobs` is owner-editable and a cap counted there could be reset). No prompt caching (the prompt is below the minimum cacheable length).
12. **Photos** (decided 2026-11-26, M6). Uploads are resized in the browser (long edge 1600 and 400, never upscaled; WebP 0.82, JPEG where the browser can't encode WebP; EXIF rotation applied, then dropped with the GPS data) and uploaded **straight from the browser** to the private `photos` bucket at `{user_id}/{photo_id}/full|thumb` (storage RLS: own folder only; no overwrite; 2 MB, webp/jpeg). The server signs 1-hour URLs when it renders a page.
   - **In the draft, by reference:** `photos: {id, width, height, alt}[]`, `coverPhotoId`, `steps[].photoId` (defaults keep v1 snapshots readable). Saving syncs `recipe_images` in the recipe's transaction: new ids must exist in the user's own folder (checked with the Storage API first), unreferenced rows go and their objects are removed after commit, `is_cover` and `step_id` are re-linked (steps are re-inserted on every save).
   - **Imported photos** are shown linked from the source (an `origin='import'` row with an http(s) `external_url`; `referrerPolicy="no-referrer"`, placeholder if the site blocks it), never copied (§1).
   - **Known gaps:** abandoned uploads stay in the user's folder until a cleanup job exists; a page left open over an hour shows broken photos until reloaded; older versions may reference photos since deleted. 1 GB free storage ≈ 3,000 photos at ~300 KB a pair.

13. **Public demo and landing page** (decided 2026-12-03, M7).
   - **The demo account is read-only, enforced in the database** (migration 008), because the shared login could otherwise be used to deface it, fill the bucket or spend the AI quota.
     - `demo_accounts(user_id)` lists demo users. `public.is_demo_user()` (security definer) checks the caller.
     - Restrictive RLS policies (`as restrictive`, ANDed with the owner policies) refuse every insert, update and delete for a demo user, on every user-writable table and on the `photos` bucket.
     - A trigger on `auth.users` refuses password, email and phone changes for a demo user, so a visitor can't lock others out through the Auth API.
     - Server actions check first (`isDemoUser()` in `lib/auth.ts`) and answer "This is the demo. Sign up to save your own." That way a blocked import never reaches the fetch or the AI call.
     - The UI hides New, Edit and Delete for the demo and shows a banner. The editor and import pages send the demo back to the list.
     - Signing out of the demo is local (this browser only), because the login is shared. Someone calling the Auth API directly could still sign every visitor out. That is only an annoyance: the next "Open the demo" works.
   - **Opening the demo** is a server action that signs in with `DEMO_EMAIL` and `DEMO_PASSWORD` from server env. The password isn't shown, but it isn't a secret either: the account can't change anything.
   - **Seeding:** `pnpm demo:seed` (`scripts/seed-demo.ts`, run by the owner, locally or with the hosted keys).
     - It creates or updates the demo user with the admin API, which needs `SUPABASE_SECRET_KEY` in the script's environment only, never in the app.
     - It replaces the demo's recipes with the six in `lib/demo/recipes.ts`: butterscotch cake, red velvet cake, mango mousse cake, chicken alfredo pasta, alfredo pizza and brownies.
     - Five of them carry the owner's photos, pre-sized in `supabase/demo/photos/`.
     - It lifts the read-only flag while it writes, then sets it again.
   - **Landing page** (`/` for signed-out visitors; signed-in visitors still go to `/recipes`): a real sample recipe (the butterscotch cake) with the working display, dial, keys and unit switch, then "Open the demo" and "Sign up". The sample renders on the client from `lib/demo/sample.ts`, which is static data: its catalog values must match `supabase/seed.sql`, and a unit test checks that. It keeps its state in the component, not the URL.
14. **A count times a size is one amount** (decided 2026-12-17, M7, after "2 x 397 g cans of condensed milk" imported as 2 of "x 397 g cans of condensed milk"). The parser reads `<count> x|× <amount> <unit>` as one quantity: "2 x 397 g cans of condensed milk" → **794 g** condensed milk. The package word and "of" leave the name; the note keeps "2 × 397 g cans" for shopping, and the review shows "2 × 397 g = 794 g" as information, like a stick of butter (§3.6). It needs a single count and a size with a known unit: "2 x 3 inch pieces" and "2–3 x 400 g cans" stay as before, flagged. "2 (14 oz) cans", with the size in brackets, is unchanged: it still counts cans, with the size in the note.

## 4. Schema (Postgres)

**The schema lives in [`supabase/migrations/`](../supabase/migrations/). Don't copy SQL back into this doc, because it will drift.**

| Migration | Contents |
|---|---|
| `…000_init_schema.sql` | enums (`recipe_source`, `pan_shape`, `scaling_rule`), tables `profiles`, `ingredients`, `pans`, `recipes`, `recipe_sections`, `recipe_ingredients`, `recipe_steps`, `recipe_images`, `recipe_versions`, `import_jobs`, plus indexes |
| `…001_rls_policies.sql` | RLS on every table, plus policies |
| `…002_triggers.sql` | profile row on signup, `recipes.updated_at` |
| `…003_import_jobs_paste.sql` | `import_jobs.url` nullable for pasted text, with a CHECK that link imports keep one (M5) |
| `…004_recipes_oven_unit.sql` | `recipes.oven_temp_unit` ('F'/'C'), only with a temperature (§3.10, M5) |
| `…005_llm_calls.sql` | `llm_calls`: every AI call (kind, ok, tokens), select-only for its owner, written by the server (§3.11, M5b) |
| `…006_photos_bucket.sql` | private `photos` bucket and its own-folder storage policies; `recipe_images` size and http(s)-link checks (§3.12, M6) |
| `…007_table_grants.sql` | explicit table privileges for `anon`/`authenticated` (hosted projects no longer grant them by default); no TRUNCATE; new tables start with none, locally too |

Tests: [`supabase/tests/schema_smoke.test.sql`](../supabase/tests/schema_smoke.test.sql) (42 pgTAP checks) [`import_jobs.test.sql`](../supabase/tests/import_jobs.test.sql) (5), and [`table_grants.test.sql`](../supabase/tests/table_grants.test.sql) (16), among others in that folder. Seed: [`supabase/seed.sql`](../supabase/seed.sql).

**What changed from the v1 draft SQL, and why.** The draft applied cleanly, but probing it found the following. The verbatim draft is in git history (commit `50eeb88`).
- **No RLS at all.** Supabase exposes `public` tables through the Data API with the public anon key, so with RLS off, anyone could read and write every table. Every table now has RLS. Child tables have no `owner_id`, so their policies check ownership through `recipes`. Global `ingredients`/`pans` are readable by `anon` and `authenticated` and writable by no one through the API. `recipe_versions` is select/insert only, so history can't be edited. Insert/update policies also check that a linked `pan_id`/`ingredient_id` is one the user can see, because FK checks ignore RLS.
- **Duplicate global ingredients were allowed.** `unique (owner_id, name)` treats NULL owners as distinct. Now `unique nulls not distinct`.
- **No `unit_code` CHECK** although §3 promised one. It's now present, and the list must equal `UNIT_CODES` in `lib/culinary/units.ts` (a test enforces this).
- **Cross-recipe references were possible.** `section_id`, `step_id` and `current_version_id` could point at another recipe's rows. These are now composite FKs (`(section_id, recipe_id) → recipe_sections(id, recipe_id)`, etc.) with `on delete set null (col)`.
- **Deleting a user failed.** `import_jobs`/`ingredients`/`pans.owner_id` had no `on delete cascade`. `recipes.pan_id` and `recipe_ingredients.ingredient_id` are now `on delete set null`.
- **Negative values were accepted** (quantities, pan dimensions, yields, times, densities). Positivity checks were added, `parse_confidence` is limited to 0–1, and `quantity_max` now requires `quantity`.
- **Missing triggers:** profile-on-signup (`security definer`, empty `search_path`) and `updated_at`.
- **11 unindexed foreign keys.** All are now indexed.

**Snapshot format:** `{ schema: 1, draft: RecipeDraft }` (`lib/recipes/schema.ts`). `RecipeDraft` is also the editor's data and the save action's input, so restoring a version is one parse. Changing `RecipeDraft` means bumping `schema` and keeping a reader for old snapshots.

**Sections:** a recipe with one untitled section stores its lines with `section_id` null and no `recipe_sections` row.

**Why snapshots and not diffs for versions:** recipes are small (a few KB), and restore becomes a single read. It also doubles as an immutable "original import" (v1). The normalized tables stay the source of truth for queries. The snapshot is only for history and restore.

**RLS:** see the list above and `…001_rls_policies.sql`. Server code that uses Drizzle must go through `withUser` or RLS is silently bypassed.

### Future tables (schema already accommodates them)

*Sketch only: not yet migrated or validated. These need the same fixes (RLS, FK cascades, indexes) when they're added.*

```sql
create table tags (id uuid primary key default gen_random_uuid(), owner_id uuid, name text, unique(owner_id,name));
create table recipe_tags (recipe_id uuid references recipes on delete cascade, tag_id uuid references tags on delete cascade, primary key (recipe_id, tag_id));

create table cook_logs (                       -- cooking log; also records scale used
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, recipe_id uuid not null references recipes on delete cascade,
  version_id uuid references recipe_versions,  -- exactly what was cooked
  cooked_at timestamptz not null default now(),
  scale_state jsonb,                           -- {mode:'pan', factor:1.84, pan_id:…, units:'metric'}
  rating smallint check (rating between 1 and 5),
  notes text, image_id uuid references recipe_images
);

create table shopping_lists (id uuid primary key default gen_random_uuid(), owner_id uuid not null, name text, created_at timestamptz default now());
create table shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references shopping_lists on delete cascade,
  ingredient_id uuid references ingredients,   -- enables merging "flour" across recipes
  source_recipe_id uuid references recipes on delete set null,
  name text not null, quantity numeric(10,4), unit_code text,
  checked boolean not null default false, position int
);
```

**Cook-mode ingredient checkboxes** are ephemeral. Keep them in `localStorage` keyed by `recipeId`, not in the DB.

## 5. Domain types (`lib/culinary/`)

```ts
type Dimension = 'volume' | 'mass' | 'count';
type UnitSystem = 'us' | 'metric';

interface UnitDef {
  code: string;            // 'cup'
  dimension: Dimension;
  toBase: number;          // ml for volume, g for mass; cup = 236.588
  system: UnitSystem | 'both';
  aliases: string[];       // ['c','cups','C.']
  fractions: boolean;      // US units display ⅓ ½ ¼; metric decimals
}
// UNITS: tsp 4.929 · tbsp 14.787 · fl_oz 29.574 · cup 236.588 · pint 473.18 · quart 946.35
//        ml 1 · l 1000 · g 1 · kg 1000 · oz 28.3495 · lb 453.592

type ScaleState =
  | { mode: 'none' }
  | { mode: 'factor'; factor: number }                 // "×2", "½"
  | { mode: 'yield';  targetQty: number }              // 24 cookies → 36
  | { mode: 'pan';    targetPanId: string; useDepth: boolean };

interface ScaleResult {
  factor: number;
  warnings: Warning[];   // 'BAKE_TIME_CHANGES' | 'LEAVENING_EXTREME' | 'SHAPE_CHANGE' | 'DEPTH_UNKNOWN'
  bakeHint?: { direction: 'shallower' | 'deeper' };  // UI writes the wording
}

render(recipe, scale: ScaleState, units: UnitSystem): RenderedRecipe  // pure; never mutates
// RenderedRecipe.steps: StepSegment[][] (rule 15): text | amount | temperature | pan
```

### Pan factor
- Area: round `π·(d/2)²`, rect `w·l`, loaf/sheet the same as rect. 9" round → 9×13: 63.6 → 117 in² = **1.84×** ✓.
- When both pans have a depth, use the volume ratio. If the shape class changes (round→rect) or the depth ratio is off by more than 20%, emit `BAKE_TIME_CHANGES` plus a direction hint (shallower means faster, deeper means slower and maybe lower temp).
- Bundt/tube use the `volume_ml` ratio. Muffin uses the `cup_count` ratio. Mixing area pans with volume pans requires depth, otherwise show `DEPTH_UNKNOWN` and fall back to an assumed 5 cm depth.
- Yield mode for pan recipes: if the recipe has `pan_id` and a yield, both modes are offered. They are mutually exclusive, and the last one chosen wins.

### Render pipeline per ingredient
1. `q × factor` (ranges scale both ends). `to_taste`/`fixed` skip this.
2. **Unit system conversion**:
   - US→metric: volume plus known density plus `prefer_mass_in_metric` gives **g**. Liquids give ml. Spoon-sized volumes stay spoons (rule 16).
   - Metric→US: mass gives cups/tbsp when density is known, otherwise oz/lb.
   - Unknown density: convert within the same dimension only, never across.
3. **Pick the best unit**: walk the ladder (tsp→tbsp→¼ cup→cup) so 0.0625 cup shows as "1 tbsp", and 18 tsp shows as "⅓ cup + 2 tsp" (allow at most 2 parts).
4. **Kitchen rounding**:
   - US fractions snap to ⅛ ¼ ⅓ ½ ⅔ ¾.
   - Grams: <10 g to 0.5 g, <100 g to 1 g, <1000 g to 5 g, then 10 g.
   - ml: same steps.
   - `count_round`: eggs round to the nearest 1. If the remainder is ¼–¾, show it as beaten egg (≈1 tbsp per ¼ egg), e.g. "2 eggs + 1 tbsp beaten egg" (or grams using `each_g`).
5. Show the original under the scaled value whenever the displayed amount differs from what was entered, using a muted "(orig. 1 cup)" label. The **Reset** button sets `ScaleState` to `none` and units to the source system.

### Display rules (decided 2026-11-25)
These settle what the pipeline above left open. `lib/culinary/` tests encode every rule. Change a rule here first, then its tests.

1. **US fractions:** snap to the nearest of 0 ⅛ ¼ ⅓ ½ ⅔ ¾ 1 (no ⅜, so ⅓ wins between them). Display as glyphs: "1½", "⅓".
2. **US volume ladder:** tsp below 1 tbsp, tbsp below ¼ cup, then cup. Snap first, then pick the unit, so 2.95 tsp → 3 tsp → **1 tbsp**. No pints/quarts/fl oz in display.
3. **US mass:** oz below 1 lb, then lb.
4. **Metric:** g/ml below 1000 (steps: 0.5 below 10, 1 below 100, 5 below 1000), then kg/L at 10 g/10 ml steps shown as decimals with at most 2 places, trailing zeros trimmed ("1.25 kg").
5. **Two parts** ("⅓ cup + 2 tsp", "1 lb + 4 oz") only when the single snapped unit is off by more than 5%. The first part is the largest allowed fraction ≤ the value. The remainder goes through the ladder, limited to smaller units, and snaps to **whole or ½ units only** (so "¾ cup + 2½ tbsp", never "¾ cup + 2¾ tbsp"); a remainder that snaps to 0 is dropped. Never more than 2 parts. Metric and ranges never use two parts.
6. **Eggs** (the catalog egg, `isEgg`): a remainder of ¼–¾ becomes whole eggs plus beaten egg (≈1 tbsp per ¼ egg, shown in US fractions of tbsp/tsp, or grams via `each_g` in metric). Otherwise round to the nearest whole. **With 3 or more whole eggs, always round to the nearest whole egg** (no beaten remainder: nobody measures 2¾ tbsp of egg into a big batch). Never "0 eggs": below ¼ egg, show beaten egg only.
7. **Other `count_round` items** round to the nearest ½ ("2½ bananas").
8. **Tiny amounts:** a value that snaps to 0 shows as "pinch" (US) or "<0.5 g" / "<0.5 ml" (metric), never "0". Counts without a unit (linear) use US fractions and bottom out at ⅛ ("⅛ onion").
9. **Factor 1 in the source unit system** shows quantities exactly as entered (no re-laddering), so Reset is the true original. The source system is the majority system of the recipe's entered units.
10. **`to_taste` / `fixed`** skip scaling but are still unit-converted.
11. **Ranges** scale both ends and share one unit, picked from the larger end.
12. **Leavening warning** fires only when the factor is > 2 or < 0.5 (exactly 2× and 0.5× don't warn).
13. **Factor** must be finite and within 0.01–100. This is `lib/culinary`'s hard limit, so any URL in that range renders. The scale sheet's "Multiply by" input accepts only **0.1–20** (decided 2026-11-26, matching the canvas), the realistic range for home cooking.
14. **Pans:** muffin ↔ non-muffin is unsupported (no reliable cup volume), and so is `other` without `volume_ml`. The UI disables those options. The bake hint is structured (`{ direction: 'shallower' | 'deeper' }`), and the UI writes the wording, with no invented percentages.
15. **Numbers in step text** (decided 2026-12-17, M7). `render()` also returns each step as segments (plain text, amount, temperature, pan), from `RenderInput.steps`. The stored text never changes. At factor 1 in the source system (rule 9) every step is plain text, exactly as written. Otherwise:
    - **Amounts with a unit** ("2 cups flour", "1½–2 tbsp", "100g") scale and convert like an ingredient line: rules 1–11, through the same pipeline. The words after the unit pick the ingredient line, up to the next punctuation, number or joining word (and, or, with, then, into, until, over, while, plus): the line whose whole name or name's last word ("sugar" finds brown sugar) comes first there, as a whole word; at the same place, the longer. With a match, the amount uses that line's rule and density (so "2 cups flour" reads 240 g in Metric, as the list does, and a `fixed` line's amount stays put); without one it scales linearly in its own dimension. An amount that comes out as written stays plain text. Not amounts: a number joined to its unit by a hyphen ("a 2-quart saucepan", "an 8-ounce package" are sizes), and the one-letter units `t`, `T` and `c` (too easy to misread, and "180 C" is Celsius).
    - **Temperatures** ("350°F", "350 °F", "350 degrees F", "180C", "180c"; without a degree sign only 3-digit numbers) are never scaled. When the page shows the other unit system they keep the written value and add the conversion, rounded to 5° as in §3.10: "350°F (175 °C)".
    - **Pans:** in pan mode, a pan size whose dimensions match the recipe's pan within 0.6 cm ("a 9-inch round pan", "9x13-inch baking dish", "23 cm springform tin", "two 8-inch pans") becomes a pan segment, carrying its "a"/"an" so the page can name the chosen pan with the right article. Other sizes ("a 12-inch skillet") and pans without dimensions stay text.
    - **Counts that name a line** (added 2026-12-17, after testing on imported recipes, whose steps rarely give amounts with units): a whole number followed, within two words, by the name of a line without a unit ("Add 3 of the eggs", "2 large eggs") scales like that line and rounds like it: eggs to whole eggs (no beaten remainder in a step), other `count_round` lines to ½, the rest to US fractions. Names match in either number ("1 egg" finds "large eggs"). When the name follows the number directly, it is part of the segment and its plural follows the count ("2 eggs" → "1 egg" at ½×). Fractions ("2/3 of the brigadeiro") are proportions and stay; so do `fixed` and `to_taste` lines.
    - **Everything else stays as written:** times ("bake 45 minutes"), counts that name no line ("divide into 12 balls", "2 cake layers"), vague amounts ("a cup of the water", "half the purée"). `mentionsTime(text)` lets the page say that times are for the original.
16. **Spoons stay spoons in Metric** (decided 2026-12-17, M7; most recipe sites with a metric switch do the same). A US volume that comes out under ¼ cup after scaling shows in tsp/tbsp in the Metric view too, on the US ladder and fractions (rules 1–2, 5, 8): "½ tsp baking powder", not "2 g". Metric spoons (5 ml, 15 ml) are the US sizes within a few per cent, and nobody weighs 2 g on a kitchen scale. From ¼ cup up it converts as before (g with a density, else ml): 3 tbsp stays 3 tbsp, 3 tbsp at 2× becomes grams. A range follows its larger end (rule 11). Amounts entered in g or ml are unchanged, and Metric→US is unchanged (small amounts already land on tsp/tbsp). `fixed` and `to_taste` lines follow it too (rule 10), and so do amounts in steps (rule 15).

## 6. Build order
1. Domain module plus tests (units, density seed, pan math, rounding). This has no UI dependency, so it can start before any design work.
2. ✅ **Done 2026-11-25, see §8.** **Design pass 1: UX wireframes (½–1 day, low-fi).** Cover the 4 screens that drive structure: recipe view with scale/unit controls and the "orig." display, structured ingredient editor, import review/fix, and recipe list. Do it here because these screens decide component boundaries and the editor's data flow. Pick a shadcn theme, type scale and colour tokens. Skip pixel polish.
3. ✅ **Done 2026-11-25 (M3).** Schema, auth, manual recipe CRUD with structured ingredient editor. Add the daily Supabase keep-alive cron (Vercel Cron hitting a route that runs `select 1`) as soon as the project is deployed. (Built: `/api/keep-alive` and `vercel.json`, daily at 09:00 UTC; it needs `CRON_SECRET` set in Vercel.)
4. ✅ **Done 2026-11-26 (M4).** Render with scaling, unit toggle and URL state. Built: `ScaleBar`, `UnitToggle` with Reset, `WarningList`, "orig." labels, and the `ScaleSheet` (Factor / Yield / Pan with `PanDiagram`s), plus "Copy link to this view". The view renders on the client from `?mode=…&units=…` and updates the URL with `history.replaceState`, so taps are instant and Back leaves the recipe; a shared link is server-rendered already scaled. Wording for warnings and pan options lives in `lib/recipes/scale-view.ts`.
5. ✅ **Done 2026-11-26 (M5).** Importer: JSON-LD and microdata, then the ingredient-line parser, then the review/fix screen (low-confidence lines highlighted), with pasted text as the fallback when a page has no recipe data or blocks the fetch. Built: `lib/import/` (pure: `parse-line`, `extract`, `paste`, `draft`, `url-guard`), `lib/fetch-page.ts`, `db/imports.ts`, `/recipes/import` (link or paste) and `/recipes/import/[jobId]` (review, or the paste fallback for a failed link). `import_jobs.raw_payload` keeps the extracted recipe and the review re-parses it, so parser fixes reach pending reviews. On the review, any ingredient or step can be removed (struck through, with Undo) or moved to the other list; a step moved to the ingredients is parsed and matched like any line (`reviewedDraft` in `lib/import/draft.ts` builds what's saved). Imported lines keep `raw_text` and `parse_confidence`; the editor shows the original under a line that's still flagged, until it's edited. Recipes credit their source ("From Test Kitchen ↗"). E2E runs against hand-written pages from `e2e/fixture-server.mjs`.
   5b. ✅ **Done 2026-11-26 (M5b).** LLM fallback: Claude Haiku for pages without structured data and for low-confidence lines (decisions in §3.11). Built: `lib/import/llm.ts` (pure: page text, output schemas, prompts, the page-text and line-word checks), `lib/import/llm-call.ts` (one bounded structured-output call; every failure is null), `lib/llm.ts` (client only when `ANTHROPIC_API_KEY` is set), `llm_calls` (migration 005) for the daily cap and token counts. The review offers an AI reading under a flagged line ("AI suggests" · Use this · Undo) and notes when a whole page was read by AI. E2E runs against a mock `/v1/messages` in `e2e/fixture-server.mjs` (`ANTHROPIC_BASE_URL`).
6. ✅ **Done 2026-11-26 (M6).** Photo upload (decisions in §3.12). Built: `lib/photos/` (pure `photos.ts`: sizes, paths, link vetting, the save's sync plan; browser `resize.ts`; server `storage.ts`: existence check, batched signing, removal, all with the user's session), `db/photos.ts` (sync inside the save's transaction, read back into the draft), `components/photos/` (`PhotoPicker` uploads straight to the private bucket; `Photo` shows a signed upload or an imported link, falling back to the grain placeholder). Editor: cover block and a photo per step. Recipe page: cover and step photos. List: cover thumbnails. E2E draws its test photo in the page, so no binary fixture is committed.
7. **Design pass 2: visual polish (2–3 days).** Do this once real recipes and photos exist, because you can't judge a design against lorem ipsum. Covers the landing/demo page, empty states, mobile layout (people cook from phones), loading skeletons, dark mode. Then seed a public demo account and launch the portfolio here, since this is the first shippable version. (Demo and landing: §3.13.)
8. Tags first (moved ahead, decided 2026-12-03), then version history, then cook mode, then search, then shopping list, then cook log. Each feature gets a quick wireframe before you build it, not a separate design phase.
   - **Tags** (decided 2026-12-03):
     - **Per-user tags** (the §4 `tags` and `recipe_tags` sketch). Any tag can be typed, and the field suggests tags you've already used plus a short starter list (cakes, bread, pasta, dinner…).
     - **The list filters by tag.**
     - **Import:** the review suggests tags from the page's `recipeCategory` and `recipeCuisine`, and you keep or drop each before importing. Nothing is tagged without asking.
     - **Still to wireframe:** the editor field and the list filter, in L. Name rules (case, length, a cap per recipe) are decided with the migration.

## 7. Verified facts (checked 2026-11-25)

Recheck these before relying on them. Limits change.

**Hosting limits**

| Fact | Value | Source |
|---|---|---|
| Vercel Hobby function duration | 300 s default and maximum (Fluid compute) | [vercel.com/docs/functions/limitations](https://vercel.com/docs/functions/limitations) |
| Vercel Hobby Cron Jobs | 100 per project, **at most once per day**, fires anywhere within the hour (±59 min). Cron Jobs is marked "legacy", to be migrated to *Schedules* (beta, Hobby min interval 15 min). | [cron usage & pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing), [schedules limits](https://vercel.com/docs/schedules/limits) |
| Supabase Free | 500 MB database, 1 GB file storage, 50,000 MAU, 5 GB egress, 2 active projects, **paused after 1 week of inactivity** | [supabase.com/pricing](https://supabase.com/pricing) |
| Supabase image transformations | Pro plan and above only | [image transformations docs](https://supabase.com/docs/guides/storage/serving/image-transformations) |
| Postgres version | Local stack (CLI 3.3.0) runs **Postgres 17** (`supabase/config.toml`). The docs don't state the hosted default for new projects, so check it on the dashboard when the project is created. The schema needs ≥15 (`NULLS NOT DISTINCT`, `SET NULL (col)`). | `supabase/config.toml` |
| Claude Haiku model ID | `claude-haiku-5-5` | [models overview](https://platform.claude.com/docs/en/about-claude/models/overview) |

**Pinned versions** (exact, no ranges; see `package.json`)

| Package | Version | Note |
|---|---|---|
| next / eslint-config-next | 16.4.6 | |
| react / react-dom | 19.3.1 | |
| typescript | 5.9.3 | The latest is 7.0.2 (the native Go port). Stayed on 5.x, the major create-next-app 16.4.6 targets. Revisit once Next documents TS 7 support. |
| eslint | 10.15.0 | 9.x is deprecated. Lint passes on 10. |
| tailwindcss / @tailwindcss/turbopack | 4.3.5 | |
| zod | 4.6.7 | |
| drizzle-orm / drizzle-kit | 0.45.4 / 0.31.11 | |
| postgres (driver) | 4.1.1 | |
| vitest / @vitest/coverage-v8 | 5.1.1 | |
| fast-check | 4.11.0 | |
| supabase (CLI) | 3.3.0 | 3.4.0 was <24 h old and blocked by pnpm's `minimumReleaseAge`. Bump later. |
| @types/react | 19.3.0 | 19.3.1 was blocked the same way. |
| @supabase/ssr / @supabase/supabase-js | 0.12.7 / 2.119.2 | Added in M3. |
| shadcn (CLI + `shadcn/tailwind.css`) | 4.23.0 | radix base, nova preset. Pulled in radix-ui 1.8.1, cmdk 1.1.1, sonner 2.0.8, lucide-react 1.79.0, class-variance-authority 0.7.1, cn 0.5.2 (shadcn's own class merger), tw-animate-css 1.4.0. next-themes was removed (no dark mode yet). Controls were resized to the §8 rules. |
| @playwright/test | 1.65.1 | Chromium only, phone viewport. |
| cheerio | 1.2.0 | Added in M5 (the latest release). Reads JSON-LD and microdata from imported pages. |
| @types/node | 24.19.2 | Unverified: match it to the Node version Vercel runs when deploying (local dev is Node 26). |

| @anthropic-ai/sdk | 1.14.0 | Added in M5b (published 2026-11-24, outside pnpm's release-age quarantine). Structured output via `messages.parse` + `zodOutputFormat`. |

## 8. Design (pass 1 decided 2026-11-25; pass 2 decided 2026-12-02/03)

The source is the Design canvas at https://claude.ai/artifact/GR9Agyh1n1Wb99F4EZ3NEz. `docs/design/canvas/` is a copy taken 2026-12-02 (`docs/design/README.md` lists its boards by page). Page "Style directions" has the five pass 1 looks; page "Screens (style E)" has the four pass 1 screens; pages "Pass 2 directions", "Screens (notebook J)", "J vs E", "K · Editorial + corrections" and "L · Kitchen instrument" are pass 2. Every recipe amount on the canvas is real `render()` output. Real photos for the boards are in `docs/design/photos-src/`.

### Pass 2 direction: L, "Kitchen instrument" (decided 2026-12-02)
**L replaces E's look.** E's colour, type and shape sections below stay until the app is restyled, and then they're rewritten for L. E's screen structure, components and the "decisions shown in the screens" still hold.

How we got here: E looked faint next to real photos. Pass 2 tried F market poster, G cookbook editorial, H playful kitchen, I "E turned up" and J kitchen notebook. J (handwriting, taped photos, sticky notes) was picked on 2026-11-27 and drawn on all four screens, then dropped: it was unique but looked cheap. G looked premium, and K (G plus J's "corrections" idea) looked like food sites that already exist. Lesson: the look has to come from what only this app does (scaling, pan maths, units), not from decoration or borrowed polish.

L treats the app as a precision kitchen tool:
- **×factor is a dark display**: orange digits above a ½–3 ruler with tick marks and a needle at the current factor.
- **Scale buttons are keys** (½× 1× 2× 3× Pan), with an indicator light on the active one. US/Metric is a recessed two-position switch.
- **A pan change is a dimensioned plan drawing**: 9″ round, 63.6 in² → ×1.84 → 9×13, 117 in².
- **Warnings are status lights**: an orange dot, a caps label ("Bake time"), then the sentence.
- **Ingredients are a spec table** (Qty, Ingredient, Base). The Base column is where the "orig." value from §5 rule 5 now sits, in place of the label under the amount. The rule itself is unchanged: it shows `render()`'s `original`, so it's blank when the amount is as entered.
- **Every recipe has a catalogue number** ("No. 014"); the list is an index with a count display. A recipe without a photo shows its pan drawing.
- **Import review** shows each line's parse confidence as a small meter (orange below 0.8). **The editor's save bar** is a display ("v2 → v3") next to a Save key.

| Role | Value | Contrast |
|---|---|---|
| Ground | #EAE8E3 | |
| Surface: fields, keys, cards | #F7F6F2 | |
| Recessed (switch track, search) | #DCD9D2 | |
| Ink | #1D1D1B | 13.8:1 on ground |
| Muted text | #5C5A54 | 5.6:1 on ground, 6.4 on surface |
| Signal orange, text and links | #B3410E | 4.7:1 on ground, 5.3 on surface |
| Signal orange on a flagged-row tint #F3E6DD | #A33B0C | 5.4:1 |
| Display background | #1D1D1B | |
| Display digits and needle | #FF8A3D | 7.2:1 on display |
| Display labels | #A9A69E | 6.9:1 on display |
| Status light (decorative dot) | #E2561A | |
| Control outlines | #7F7B74 | 3.4:1 on ground, 3.9 on surface |
| Rules | #CFCBC2 (rows), #1D1D1B (section heads) | decorative |

Type: **Archivo** (variable width; titles and headings in caps at about 118% width, labels in caps at 112% width with +0.14em tracking) and **Martian Mono** for every number (amounts, ×factor, catalogue numbers, specs). Both are on Google Fonts under the SIL Open Font License. Photos have square corners and a 1 px ink frame; keys and fields have 8 px radii; the display has 14 px.

**Scale sheet** (`LScale`): the same Factor / Yield / Pan tabs, wording and limits as the built sheet (0.1–20, "The recipe makes 10 slices."), as a three-position switch. A preview display at the top shows the factor the current tab would apply, with the needle; outside ½–3 it reads "OFF SCALE" instead of pinning the needle. Each pan is a key with its plan drawn to one shared scale (the same `panOptions()` diagrams), its size, and its factor; the recipe's own pan is marked Base, the selected one has its light on, and a pan that can't convert (muffin tin) is dashed with the reason. "Use pan depths" is a toggle switch. Apply is the dark key and repeats the factor ("Apply ×1.84").

**L in the app** (`app/globals.css`, decided 2026-12-02). Primary actions are dark keys, and orange is kept for signals:
- `--background` ground, `--card`/`--popover` surface, `--foreground` ink, `--muted-foreground` muted text.
- `--primary` #1D1D1B with `--primary-foreground` #F7F6F2 (15.6:1).
- `--muted`, `--secondary` and `--accent` are the recessed grey #DCD9D2. Ink on it is 12.0:1, muted text 4.9:1. Signal orange on it is only 4.05:1, so orange text never sits on recessed grey.
- `--destructive`, `--ring` and the new `--signal` are #B3410E, and `--signal-strong` is #A33B0C (for the tint). `--warning-muted` is the flagged-row tint #F3E6DD.
- New `--display`, `--display-foreground` and `--display-muted` are the dark panel and its orange digits and grey labels. `--led` is the decorative indicator dot.
- `--border` is the rule colour #CFCBC2; `--input` is the control outline #7F7B74.
- `--radius` is 0.5rem.

Utilities in `globals.css`: `caps-label`, `key`, `key-pressed`, `recessed` and `display-panel`. h1–h3 are Archivo bold caps at 118% width. Fonts load in `app/layout.tsx`: Archivo with the `wdth` axis as `--font-archivo` (sans and heading), and Martian Mono as `--font-martian` (mono).

**Built in L** (2026-12-02): every screen.
- **Shared parts:** buttons are keys (`Button` default = pressed dark key, outline = raised key, both `rounded-lg`). Form labels are caps labels, and accent text (links, Undo, Add) is signal orange. A missing photo shows a drafting hatch (`grain`) or a dashed frame with a pan plan.
- **Recipe screen:** the ×factor display with its dial, and the scale keys. Warnings are status lights, and each note from `warningNotes()` carries a label: Bake time, Pan depth, Leavening or Not scaled. Ingredients are the Qty | Ingredient | Base table, and the Base cell is read as "Base amount …".
- **List:** the count display, then framed thumbnails and a mono spec line.
- **Editor:** a "Saves as v2 → v3" display next to Save.
- **Import:** a confidence meter on each flagged line, and the import bar is a display.
- **Dropped (2026-12-03):** the catalogue number ("No. 014") from the boards. It is decoration that doesn't come from the app's maths, and it would need a schema change.
- **Font rendering:** Linux Chromium hints Archivo and spaces letters unevenly. macOS, iOS and Windows don't. Take screenshots with `--font-render-hinting=none`.

**Bevel and glow** (decided 2026-12-03): slightly stronger than the boards. They live in variables in `globals.css`, so each mode sets its own:
- `--key-bevel` is `inset 0 -4px 0` at 15% ink (the boards used 3px at 10%).
- `--key-press` is `inset 0 2px 4px` at 55%.
- `--glow` is `0 0 9px` at 80%, on the needle and the lights.
- `--recess`, `--display-inset` and `--key-lift` complete the set.

**Dark mode** (decided 2026-12-03): it follows the system setting (`prefers-color-scheme`) and there is no in-app switch. The same instrument, in a dark room:
- The display sinks below the ground and gets a 1px edge.
- A pressed key sinks too, to near-black with a light edge (`--key-on`, `--key-on-foreground`, `--key-on-edge`). It doesn't invert to light, because orange on a light key would be about 2:1.
- Primary buttons (Save, Import) are light keys with dark text.
- Toasts follow the system setting, and the browser bar colour follows the ground (`viewport.themeColor`).
- shadcn's `dark:` utility classes were removed from `components/ui`, so the tokens alone decide.

| Role | Dark value | Contrast |
|---|---|---|
| Ground (`--background`) | #171716 | ink 14.9:1, muted 7.4:1, signal 7.7:1 |
| Surface (`--card`) | #22211F | ink 13.4:1, muted 6.6:1, signal 6.9:1 |
| Recessed / muted | #0E0E0D | ink 16.1:1, muted 7.9:1, signal 8.2:1 |
| Ink | #ECEAE4 | |
| Muted text | #A9A69E | |
| Signal orange (text, ring, destructive) | #FF8A3D | |
| Flagged tint / text on it | #3B2619 / #FFA066 | 7.1:1 |
| Display / digits / labels | #0A0A09 / #FF8A3D / #A9A69E | 8.5:1, 8.1:1 |
| Pressed key | #0A0A09, edge #ECEAE4 | orange 8.5:1, text 16.5:1 |
| LED (decorative) | #FF6A2A | |
| Rules (`--border`) | #34332F | decorative |
| Control outline (`--input`) | #858179 | 4.6:1 on ground, 4.2:1 on surface |

L has no open design questions left.

### Pass 1 direction: E, "Japandi with notebook numbers"
Five directions were tried on the same brownie recipe: A Japandi + wabi-sabi, B mid-century riso, C test-kitchen notebook, D recipe-box cottage, and E. **E won.** It takes A's calm (warm off-white, one muted accent, thin rules, lots of space) and adds C's precision where it matters: monospaced amounts so fractions line up, a large ×factor readout, numbered steps, and pan diagrams with their areas in the scale sheet. Texture (paper grain) appears only on photo placeholders and empty states.

### Colour tokens → shadcn variables
Contrast is measured against `--background` (#F3EFE7) unless noted. All text pairs pass WCAG AA (4.5:1).

| Role | Hex | shadcn variable | Contrast |
|---|---|---|---|
| Page background | #F3EFE7 | `--background` | |
| Surface: cards, sheets, bars, inputs | #FBF9F4 | `--card`, `--popover` | |
| Text | #2A2622 | `--foreground`, `--card-foreground` | 13.1:1 (14.3 on surface) |
| Muted text | #6A6158 | `--muted-foreground` | 5.3:1 (5.8 on surface) |
| Accent (matcha): primary buttons, active chips, ×factor, step numbers | #56633F | `--primary`, `--ring` | 5.6:1 |
| Text on accent | #FBF9F4 | `--primary-foreground` | 6.1:1 |
| Warning (clay): bake/leavening notes, unmatched lines, delete | #8F4329 | `--destructive` | 6.1:1 (6.0 on its tint) |
| Warning tint: row behind a flagged line | #F6ECE6 | (custom `--warning-muted`) | |
| Matched-chip tint | #E8EBE0 | `--accent` | text 12.4:1 |
| Placeholder fill (grain base) | #E7E0D3 | `--muted` | |
| Divider rules | #DDD5C8 / #E5DED2 | `--border` | decorative only |
| **Control outline**: inputs, outline buttons, chips | **#928778** | `--input` | 3.07:1 |

**Fix found while recording this:** the canvas draws control outlines in #CFC6B8, which is only 1.47:1. WCAG 1.4.11 asks for 3:1 on the boundary of an input or button. The app uses #928778 for `--input`; the canvas wasn't redrawn for it.

Dark mode isn't designed yet (pass 2).

### Type
All three fonts are on Google Fonts under the SIL Open Font License, loaded with `next/font/google` (self-hosted at build time, no runtime request to Google).

| Use | Font | Weights | Sizes (px) |
|---|---|---|---|
| Recipe title | Shippori Mincho | 600 | 30 |
| Section headings, sheet titles | Shippori Mincho | 500 | 20–22 |
| Card titles in the list | Shippori Mincho | 500 | 18 |
| Body, labels, buttons | DM Sans | 400 / 500 | 15 (labels 13, meta 12–13) |
| Amounts, ×factor, step numbers, "orig.", chip quantities | DM Mono | 500 / 400 | 14.5 amounts, 22 factor, 12 "orig." |
| Eyebrow labels ("SCALE") | DM Sans | 400, uppercase, +0.12em | 12 |

**Fractions** (changed 2026-11-26: DM Mono's own ¼ ½ ¾ are tiny stacked glyphs, and ⅓ ⅛ fall back to another font). Amounts keep the Unicode glyph in the text, but `components/fractions.tsx` draws each one as a raised numerator, "/" and denominator in the surrounding digits, with a little space after a whole number ("1 ³/4"). Text fields (the editor's Amount) show the typed form instead: "1 1/2".

### Shape and spacing
- Phone first. Designed at 390 × 844, with 24 px side padding.
- Pills (radius = height ÷ 2) for buttons, chips and segmented controls. 10–12 px radius for inputs and option cards. 22 px top corners on bottom sheets. Photo placeholders use slightly uneven radii (6/22/8/18) as the one wabi-sabi touch.
- Touch targets are at least 44 px tall.
- Lists are separated by 1 px rules, not boxed cards.

### The four screens and their components
| Screen | Components | State |
|---|---|---|
| **Recipe list** | `SearchField`, `NewRecipeMenu` (import link / paste text / write), `RecipeCard`, `EmptyState` (the same three ways in) | Search text in the URL (`?q=`) |
| **Recipe view** | `ScaleBar` (½× 1× 2× 3× chips, "More", ×factor readout), `UnitToggle`, `WarningList`, `IngredientLine` (amount, name, prep, "orig." label, leavening note), `ScaleSheet` (Factor / Yield / Pan tabs; `PanPicker` with `PanDiagram`), `RecipeMenu` | Scale and units in the URL (`lib/culinary/url.ts`); sheet and menu open in component state |
| **Ingredient editor** | `RecipeMetaForm`, `SectionList` (drag to reorder), `ParsedLineEditor` (type a line, see chips live), `ChipPicker` (unit / ingredient), `AddIngredientForm` (§3.7), `SaveBar` | Draft in component state. Save writes the normalized rows plus a new version snapshot. |
| **Import review** | `SourceCard` (title, site, attribution; the photo stays linked), `ReviewLine` (`raw_text` above the chips; confidence < 0.8 highlighted with a one-tap fix), `PasteFallback`, `ImportBar` | `import_jobs` row on the server; edits in component state until Import |

Decisions shown in the screens:
- When the chosen pan is active, the "More" chip shows its name ("9×13").
- **Reset to original** sits next to the unit toggle and only changes the view. **Version history** lives in the ⋯ menu, because it changes data (§2).
- Bake-time and leavening warnings sit between the scale bar and the ingredients, in clay with an icon, never as a modal.
- Import never blocks on flagged lines: "You can import now and fix them later."

### Tablet and desktop (decided 2026-12-03)
Phone first; two breakpoints, Tailwind's own:
- **Tablet (`md`, ≥768px):** every screen is one centred column, 672px (`max-w-2xl`) instead of the phone's 576px. Nothing moves.
- **Desktop (`lg`, ≥1024px):** the shell widens to 1152px (`max-w-6xl`).
  - **Recipe page:** the instrument sits on the left (photo, title, meta, display, keys, unit switch, warnings), in a 416px column that stays in view (`sticky`). Ingredients and method scroll on the right. You can change the scale while reading the amounts without scrolling back up.
  - **List:** the index rows run in two columns.
  - **Landing:** the same pattern as the recipe page: the pitch, buttons and feature list on the left, the working sample on the right.
  - **Editor, import and import review** stay one 672px column, because a form gets harder to scan when it's wider.
- **The scale sheet** is a bottom sheet on phones and a centred dialog (512px) from tablet up.

### Cook mode (designed 2026-12-10; built in §6 step 8)
Drawn on the canvas as `LCook` (page "L · Kitchen instrument").
- **Entry:** a Cook key on the recipe page opens `/recipes/[id]/cook` with the same scale and units in the URL, which the header shows as a small display ("×2 US"). The current step is in the URL too (`replaceState`, as on the recipe page). Check-offs stay in `localStorage` (§4). The screen stays awake while it's open (Wake Lock API, where the browser has it).
- **One step per screen:**
  - The step display ("02/04") with a progress light per step, and a light showing the screen stays on.
  - "Use in this step": the scaled lines this step uses, as checkboxes. Checked lines are struck through.
  - The step text at 23px.
  - Readouts when the step mentions the oven or baking: oven temperature, and the recipe's cook time.
  - Back and Next keys (drawn arrows) at the bottom; Next becomes Done on the last step. "All ingredients N/M ready" above them opens the full checklist by section.
- **Which lines a step uses** (no schema change):
  - A line belongs to a step when its name, its catalog name, an alias, or its name's last word ("sugar" finds brown sugar) appears in the step text, as a whole word.
  - A match that is the step's first word doesn't count ("Butter the pan" is a verb).
  - A step that names a section ("For the butterscotch") uses that section's lines; otherwise the first section's.
  - It will sometimes miss or mismatch a line; the full checklist is one tap away.
- **Tablet landscape and desktop:** the checklist on the left, the step on the right.

### Your own pans (decided 2026-12-10, M7)
Drawn on the canvas as `LPanAdd`. No schema change: own pans are `pans` rows with `owner_id` (RLS from migration 001; the demo can't add any, migration 008).
- **Where:** a dashed "Add a pan" card at the end of the scale sheet's Pan grid, and "Add a pan…" at the end of the editor's Pan list. Both open the same form; saving picks the new pan straight away. Editing and deleting are on a "Your pans" page (`/pans`, in the account menu).
- **Four kinds:**

  | Kind | Asks for | Stored as |
  |---|---|---|
  | Round | across | `round`, `diameter_cm` |
  | Square or rectangle (loaf and sheet pans too) | width × length | `square` when the sides match, else `rectangle`; `width_cm`, `length_cm` |
  | Bundt or tube | cups (US) or litres it holds | `bundt`, `volume_ml` |
  | Muffin tin | number of cups | `muffin`, `cup_count` |

  Depth is optional for round and rectangular pans. Sizes are typed in inches or cm (a switch on the form, starting from the recipe's US/Metric view) and stored in cm, rounded to 0.01. Limits: sides up to 100 cm, depth up to 30 cm, up to 10 L, 1–48 cups.
- **The plan display** draws the pan and, from the scale sheet, shows its factor against the recipe's pan.
- **The name** fills itself from the sizes ("10 in round", "9×13 in rectangle", "12-cup bundt", "24-cup muffin tin") until you type your own.
- **Deleting** a pan that recipes use asks first and names how many: those recipes lose their pan (`on delete set null`), so pan scaling stops for them until another pan is picked.

### Photo treatment (decided 2026-12-10, M7)
Checked against the five real photos in the demo (upright 3:4 phone shots).
- **The crop stays:** a centre crop (`object-cover`), 220px tall on the recipe page (300px on tablet), a 76px square in the list, in a 1px ink frame. On all five it kept the food and dropped the clutter around it. No focal-point setting, so no schema change.
- **Tap to see it whole:** cover and step photos open uncropped on the dark display colour (`ViewablePhoto`), with the alt text as a caption. ✕, Escape or a tap closes it. Imported photos open the same way, still loaded without a referrer. A photo that failed to load stays a plain placeholder and doesn't open.
- **No filters or tints**, in either colour scheme.

### Numbers in step text (decided 2026-12-17, M7)
Options weighed: leave the text alone (A), rewrite what can be computed (B), or flag each number with its scaled value beside it (C). A leaves "whisk in 2 cups flour" next to a list line reading 4 cups; C doubles the numbers to read, worst at cook mode's 23px. **B was chosen, plus a note about times.** The rule is §5 rule 15; on the page:
- **Rewritten amounts** are set in DM Mono at the step's size, like the list's amounts. A tap toggles "(orig. 2 cups)" after it, the step's version of the Base column. Temperatures show the conversion in brackets, as the oven line does.
- **The chosen pan** replaces a matching pan size as its short label ("an 8 in round pan", "a 9×13 dish"), in DM Mono, with the original under the same tap.
- **Times aren't touched.** When the factor isn't 1 and a step mentions a time, one muted line above the steps says "Times are for the original recipe: check early."
- Cook mode (§6 step 8) shows the same segments.

### Not decided yet
- **Import sets the recipe's pan from the method** (raised 2026-12-17). Imported recipes have no pan, so pan scaling and the pan rewrite in steps (§5 rule 15) never apply to them, though their steps often name one ("grease and line a 9 inch square cake tin"). Proposal: the review screen suggests the first pan size the steps name as the recipe's pan, matched against the presets and the user's pans with rule 15's pan reader. When none matches (no preset is a 9 in square), it offers to add that pan (§8 "Your own pans"). Open: whether to suggest only or set it by default, and where on the review screen. Not built in M7.
