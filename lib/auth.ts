import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isDemo } from "@/db/demo";
import { getDb } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

export { isMissingAccount } from "./missing-account";

/**
 * Data Access Layer for identity. Every page, action and route that touches user
 * data gets the user id from here, never from the client or from proxy.ts.
 * getClaims() verifies the JWT (never use getSession() on the server: it trusts
 * the cookie without checking it).
 */
export async function getUser(): Promise<{ id: string; email: string | null } | null> {
  // Identity is always request-time: getClaims() checks the token's expiry against
  // the clock, which Next forbids while prerendering (blocking-prerender-current-time).
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  return { id: sub, email: typeof data.claims.email === "string" ? data.claims.email : null };
}

export async function requireUserId(): Promise<string> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user.id;
}

/** What a write action answers for the read-only demo (doc §3.13). The database refuses
 *  the write anyway; checking first gives a clear message and skips fetches and AI calls. */
export const DEMO_READ_ONLY = "This is the demo, so changes aren’t saved. Sign up to save your own recipes.";

/** Whether this signed-in user is the read-only demo account. */
export async function isDemoUser(userId: string): Promise<boolean> {
  return isDemo(getDb(), userId);
}

/** For pages that only make sense if you can save (editor, import): the demo goes back to the list. */
export async function requireWritableUserId(): Promise<string> {
  const userId = await requireUserId();
  if (await isDemoUser(userId)) redirect("/recipes");
  return userId;
}

/** Ends the session of an account that no longer exists, and sends the visitor to sign in. */
export async function endMissingAccount(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut(); // clears the cookies even though the server no longer knows the user
  redirect("/login?error=gone");
}

/** Only same-site relative paths, so ?next= can't send someone to another site. */
export function safeNext(next: unknown, fallback = "/recipes"): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : fallback;
}
