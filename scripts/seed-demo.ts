// Creates or refreshes the read-only public demo (doc §3.13). Run by the owner:
//   pnpm demo:seed                       local (reads .env.local; the admin key comes from `supabase status`)
//   NEXT_PUBLIC_SUPABASE_URL=… DATABASE_URL=… SUPABASE_SECRET_KEY=… DEMO_EMAIL=… DEMO_PASSWORD=… pnpm demo:seed
//                                        hosted (shell variables win over .env.local)
// SUPABASE_SECRET_KEY is only ever read here, never by the app.
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { matchIngredient } from "@/db/ingredients";
import { listPans } from "@/db/pans";
import { createRecipe } from "@/db/recipes";
import { DEMO_RECIPES, type DemoRecipe } from "@/lib/demo/recipes";
import { photoPaths } from "@/lib/photos/photos";
import { emptyLine, fahrenheitToC, type RecipeDraft } from "@/lib/recipes/schema";

const PHOTOS = join(process.cwd(), "supabase/demo/photos");
const SIZES = JSON.parse(readFileSync(join(PHOTOS, "sizes.json"), "utf8")) as Record<string, { width: number; height: number }>;

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see .env.example).`);
  return v;
}

function secretKey(url: string): string {
  if (process.env.SUPABASE_SECRET_KEY) return process.env.SUPABASE_SECRET_KEY;
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error("SUPABASE_SECRET_KEY is needed for a hosted project.");
  const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  return status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
}

async function toDraft(db: Db, userId: string, r: DemoRecipe, photoId: string | null): Promise<RecipeDraft> {
  const pans = await listPans(db, userId);
  const panId = r.pan ? (pans.find((p) => p.label === r.pan)?.id ?? null) : null;
  if (r.pan && !panId) throw new Error(`No preset pan "${r.pan}".`);
  const size = r.photo ? SIZES[r.photo.file] : null;
  return {
    title: r.title,
    description: r.description,
    yieldQty: r.yieldQty,
    yieldUnit: r.yieldUnit,
    panId,
    prepMin: r.prepMin,
    cookMin: r.cookMin,
    ovenTempC: r.ovenF === null ? null : fahrenheitToC(r.ovenF),
    ovenUnit: r.ovenF === null ? null : "F",
    sections: await Promise.all(
      r.sections.map(async (s) => ({
        title: s.title,
        ingredients: await Promise.all(
          s.lines.map(async (l) => ({
            ...emptyLine(),
            quantity: l.quantity ?? null,
            unitCode: l.unit ?? null,
            name: l.name,
            preparation: l.preparation ?? null,
            note: l.note ?? null,
            isOptional: l.optional ?? false,
            ingredientId: (await matchIngredient(db, userId, l.name))?.id ?? null,
          })),
        ),
      })),
    ),
    steps: r.steps.map((body) => ({ body, photoId: null })),
    photos: photoId && size && r.photo ? [{ id: photoId, width: size.width, height: size.height, alt: r.photo.alt }] : [],
    coverPhotoId: photoId,
  };
}

async function main() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const email = env("DEMO_EMAIL");
  const password = env("DEMO_PASSWORD");
  const admin = createClient(url, secretKey(url), { auth: { persistSession: false, autoRefreshToken: false } });
  const { db, client } = createDb(env("DATABASE_URL"));
  try {
    const [existing] = (await db.execute(sql`select id from auth.users where email = ${email}`)) as unknown as { id: string }[];
    // lift the read-only flag while writing (the trigger and RLS check demo_accounts)
    if (existing) await db.execute(sql`delete from demo_accounts where user_id = ${existing.id}`);

    let userId: string;
    if (existing) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
      if (error) throw error;
      userId = existing.id;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      userId = data.user.id;
    }

    // start clean: recipes (rows cascade) and every file in the demo's folder
    await db.execute(sql`delete from recipes where owner_id = ${userId}`);
    const bucket = admin.storage.from("photos");
    const { data: folders } = await bucket.list(userId, { limit: 1000 });
    const stale = (folders ?? []).flatMap((f) => [`${userId}/${f.name}/full`, `${userId}/${f.name}/thumb`]);
    if (stale.length) await bucket.remove(stale);

    // reverse, so the first recipe is the most recently updated and tops the list
    for (const r of [...DEMO_RECIPES].reverse()) {
      let photoId: string | null = null;
      if (r.photo) {
        photoId = randomUUID();
        const paths = photoPaths(userId, photoId);
        for (const [path, file] of [[paths.full, "full"], [paths.thumb, "thumb"]] as const) {
          const body = readFileSync(join(PHOTOS, `${r.photo.file}.${file}.jpg`));
          const { error } = await bucket.upload(path, body, { contentType: "image/jpeg" });
          if (error) throw error;
        }
      }
      const draft = await toDraft(db, userId, r, photoId);
      await createRecipe(db, userId, draft, undefined, { uploads: new Set(photoId ? [photoId] : []) });
      console.log(`  ${r.title}${photoId ? " (photo)" : ""}`);
    }

    await db.execute(sql`insert into demo_accounts (user_id) values (${userId}) on conflict do nothing`);
    console.log(`Demo ready: ${email}, ${DEMO_RECIPES.length} recipes, read-only.`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
