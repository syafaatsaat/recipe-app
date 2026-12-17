import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emptyDraft } from "@/lib/recipes/schema";
import { createDb } from "./client";
import { addMyPan, deleteMyPan, listMyPans, listPans, updateMyPan } from "./pans";
import { createRecipe, getRecipe } from "./recipes";

const URL = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const { db, client } = createDb(URL);

const ALICE = "aaaaaaaa-9999-0000-0000-000000000000";
const BOB = "bbbbbbbb-9999-0000-0000-000000000000";
const round10 = { label: "10 in round", shape: "round" as const, diameterCm: 25.4, widthCm: null, lengthCm: null, depthCm: 5.08, volumeMl: null, cupCount: null };

beforeAll(async () => {
  await db.execute(sql`delete from auth.users where id in (${ALICE}, ${BOB})`);
  await db.execute(sql`insert into auth.users (id, email) values (${ALICE}, 'a9@test.local'), (${BOB}, 'b9@test.local')`);
});

afterAll(async () => {
  await db.execute(sql`delete from auth.users where id in (${ALICE}, ${BOB})`);
  await client.end();
});

describe("own pans", () => {
  it("adds a pan the owner sees with the presets, and no one else does", async () => {
    const pan = await addMyPan(db, ALICE, round10);
    expect(pan).toMatchObject({ label: "10 in round", mine: true, shape: "round", diameterCm: 25.4, depthCm: 5.08 });
    expect((await listPans(db, ALICE)).filter((p) => p.mine).map((p) => p.id)).toEqual([pan.id]);
    expect((await listPans(db, BOB)).some((p) => p.id === pan.id)).toBe(false);
    expect((await listPans(db, ALICE)).some((p) => !p.mine)).toBe(true);
  });

  it("lists the owner's pans with how many recipes use each", async () => {
    const pan = await addMyPan(db, ALICE, { ...round10, label: "Mum's tin" });
    await createRecipe(db, ALICE, { ...emptyDraft(), title: "Uses it", panId: pan.id });
    const mine = await listMyPans(db, ALICE);
    expect(mine.find((p) => p.id === pan.id)?.recipeCount).toBe(1);
    expect(mine.every((p) => p.mine)).toBe(true);
    expect(await listMyPans(db, BOB)).toEqual([]);
  });

  it("updates only the owner's own pans", async () => {
    const pan = await addMyPan(db, ALICE, round10);
    expect(await updateMyPan(db, BOB, pan.id, { ...round10, label: "Stolen" })).toBeNull();
    const preset = (await listPans(db, ALICE)).find((p) => !p.mine)!;
    expect(await updateMyPan(db, ALICE, preset.id, { ...round10, label: "Renamed preset" })).toBeNull();
    expect(await updateMyPan(db, ALICE, pan.id, { ...round10, label: "11 in round", diameterCm: 27.94 })).toMatchObject({ label: "11 in round", diameterCm: 27.94 });
  });

  it("deletes only the owner's own pans; recipes that used one keep no pan", async () => {
    const pan = await addMyPan(db, ALICE, round10);
    const recipeId = await createRecipe(db, ALICE, { ...emptyDraft(), title: "Loses its pan", panId: pan.id });
    expect(await deleteMyPan(db, BOB, pan.id)).toBe(false);
    const preset = (await listPans(db, ALICE)).find((p) => !p.mine)!;
    expect(await deleteMyPan(db, ALICE, preset.id)).toBe(false);
    expect(await deleteMyPan(db, ALICE, pan.id)).toBe(true);
    expect((await getRecipe(db, ALICE, recipeId))?.draft.panId).toBeNull();
  });
});
