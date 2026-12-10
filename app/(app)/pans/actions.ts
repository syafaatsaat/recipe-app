"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addMyPan, deleteMyPan, updateMyPan, type PanOption } from "@/db/pans";
import { DEMO_READ_ONLY, endMissingAccount, isDemoUser, isMissingAccount, requireUserId } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { parsePanForm, type PanFormField, type PanFormValues } from "@/lib/pans/pan-form";

// Your own pans (doc §8). The form's values are re-validated here with the same parser.
const text = z.string().max(100);
const formSchema = z.object({
  kind: z.enum(["round", "rect", "ring", "muffin"]),
  unit: z.enum(["in", "cm"]),
  across: text, width: text, length: text, depth: text, holds: text, count: text, name: text,
}) satisfies z.ZodType<PanFormValues>;

export type PanResult =
  | { ok: true; pan: PanOption }
  | { ok: false; error: string; errors?: Partial<Record<PanFormField, string>> };

const NOT_YOURS = "That pan doesn’t exist or isn’t yours.";

async function parse(input: unknown) {
  const form = formSchema.safeParse(input);
  if (!form.success) return { ok: false as const, error: "Some fields need fixing." };
  const r = parsePanForm(form.data);
  return r.ok ? r : { ok: false as const, error: "Some fields need fixing.", errors: r.errors };
}

async function failed(where: string, e: unknown): Promise<PanResult> {
  if (isMissingAccount(e)) await endMissingAccount();
  console.error(where, e);
  return { ok: false, error: "Couldn’t save the pan. Try again." };
}

export async function addPan(input: unknown): Promise<PanResult> {
  const userId = await requireUserId();
  if (await isDemoUser(userId)) return { ok: false, error: DEMO_READ_ONLY };
  const r = await parse(input);
  if (!r.ok) return r;
  try {
    const pan = await addMyPan(getDb(), userId, r.pan);
    revalidatePath("/pans");
    return { ok: true, pan };
  } catch (e) {
    return failed("addPan failed", e);
  }
}

export async function updatePan(id: string, input: unknown): Promise<PanResult> {
  const userId = await requireUserId();
  if (await isDemoUser(userId)) return { ok: false, error: DEMO_READ_ONLY };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: NOT_YOURS };
  const r = await parse(input);
  if (!r.ok) return r;
  try {
    const pan = await updateMyPan(getDb(), userId, id, r.pan);
    if (!pan) return { ok: false, error: NOT_YOURS };
    revalidatePath("/pans");
    return { ok: true, pan };
  } catch (e) {
    return failed("updatePan failed", e);
  }
}

export async function removePan(id: string): Promise<{ error: string } | void> {
  const userId = await requireUserId();
  if (await isDemoUser(userId)) return { error: DEMO_READ_ONLY };
  if (!z.uuid().safeParse(id).success) return { error: NOT_YOURS };
  try {
    if (!(await deleteMyPan(getDb(), userId, id))) return { error: NOT_YOURS };
  } catch (e) {
    if (isMissingAccount(e)) await endMissingAccount();
    console.error("removePan failed", e);
    return { error: "Couldn’t delete the pan. Try again." };
  }
  revalidatePath("/pans");
  revalidatePath("/recipes", "layout");
}
