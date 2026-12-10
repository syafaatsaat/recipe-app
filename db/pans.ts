import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Pan } from "@/lib/culinary";
import type { Db } from "./client";
import type { PanRow } from "@/lib/pans/pan-form";
import { pans, recipes } from "./schema";
import { withUser } from "./withUser";

export interface PanOption extends Pan {
  label: string;
  mine: boolean;
}

const n = (v: string | null) => (v === null ? null : Number(v));

function toOption(p: typeof pans.$inferSelect): PanOption {
  return {
    id: p.id,
    label: p.label,
    mine: p.ownerId !== null,
    shape: p.shape,
    diameterCm: n(p.diameterCm),
    widthCm: n(p.widthCm),
    lengthCm: n(p.lengthCm),
    depthCm: n(p.depthCm),
    volumeMl: n(p.volumeMl),
    cupCount: p.cupCount,
  };
}

const str = (v: number | null) => (v === null ? null : String(v));
function columns(row: PanRow) {
  return {
    label: row.label,
    shape: row.shape,
    diameterCm: str(row.diameterCm),
    widthCm: str(row.widthCm),
    lengthCm: str(row.lengthCm),
    depthCm: str(row.depthCm),
    volumeMl: str(row.volumeMl),
    cupCount: row.cupCount,
  };
}

/** Presets plus the user's own pans. */
export async function listPans(db: Db, userId: string): Promise<PanOption[]> {
  const rows = await withUser(db, userId, (tx) =>
    tx.select().from(pans).orderBy(sql`${pans.ownerId} is not null`, asc(pans.label)),
  );
  return rows.map(toOption);
}

/** The user's own pans (doc §8), with how many of their recipes use each. */
export async function listMyPans(db: Db, userId: string): Promise<(PanOption & { recipeCount: number })[]> {
  const rows = await withUser(db, userId, (tx) =>
    tx
      .select({ pan: pans, recipeCount: count(recipes.id) })
      .from(pans)
      .leftJoin(recipes, eq(recipes.panId, pans.id))
      .where(eq(pans.ownerId, userId))
      .groupBy(pans.id)
      .orderBy(asc(pans.label)),
  );
  return rows.map((r) => ({ ...toOption(r.pan), recipeCount: r.recipeCount }));
}

/** Adds one of the user's own pans. `row` comes from lib/pans parsePanForm. */
export async function addMyPan(db: Db, userId: string, row: PanRow): Promise<PanOption> {
  const [inserted] = await withUser(db, userId, (tx) =>
    tx.insert(pans).values({ ownerId: userId, ...columns(row) }).returning(),
  );
  return toOption(inserted);
}

/** Changes one of the user's own pans; null when it isn't theirs (presets included). */
export async function updateMyPan(db: Db, userId: string, id: string, row: PanRow): Promise<PanOption | null> {
  const [updated] = await withUser(db, userId, (tx) =>
    tx.update(pans).set(columns(row)).where(and(eq(pans.id, id), eq(pans.ownerId, userId))).returning(),
  );
  return updated ? toOption(updated) : null;
}

/** Deletes one of the user's own pans; recipes that used it keep no pan (on delete set null). */
export async function deleteMyPan(db: Db, userId: string, id: string): Promise<boolean> {
  const deleted = await withUser(db, userId, (tx) =>
    tx.delete(pans).where(and(eq(pans.id, id), eq(pans.ownerId, userId))).returning({ id: pans.id }),
  );
  return deleted.length > 0;
}
