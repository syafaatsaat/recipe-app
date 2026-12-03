import { sql } from "drizzle-orm";
import type { Db } from "./client";
import { withUser } from "./withUser";

/** Whether the user is a read-only demo account (doc §3.13, migration 008). */
export async function isDemo(db: Db, userId: string): Promise<boolean> {
  return withUser(db, userId, async (tx) => {
    const [row] = (await tx.execute(sql`select public.is_demo_user() as demo`)) as unknown as { demo: boolean }[];
    return row?.demo === true;
  });
}
