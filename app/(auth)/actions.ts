"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEMO_READ_ONLY, getUser, isDemoUser, safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string; fields?: { email?: string } };

const email = z.email("Enter a valid email address.").trim().toLowerCase();
const newPassword = z.string().min(8, "Use at least 8 characters.").max(72, "Use at most 72 characters.");

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields: { email: String(form.get("email") ?? "") } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "That email and password don’t match.", fields: { email: parsed.data.email } };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email, password: newPassword }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields: { email: String(form.get("email") ?? "") } };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${await origin()}/auth/confirm?next=/recipes` },
  });
  if (error) return { error: error.message, fields: { email: parsed.data.email } };
  // No session means the project requires email confirmation (hosted default).
  if (!data.session) return { message: "Check your email for a link to finish signing up." };
  redirect("/recipes");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await origin()}/auth/confirm?next=/reset-password`,
  });
  // Same answer whether or not the account exists, so this can't be used to find accounts.
  return { message: "If that email has an account, a reset link is on its way. Open it in this browser." };
}

export async function resetPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = newPassword.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // the database refuses it anyway (migration 008); say why instead of "link expired"
  const user = await getUser();
  if (user && (await isDemoUser(user.id))) return { error: DEMO_READ_ONLY };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: "That reset link has expired. Ask for a new one." };
  redirect("/recipes");
}

/** "Open the demo" on the landing page (doc §3.13): signs in to the read-only demo account
 *  with credentials from server env, so the password is never sent to the browser. */
export async function openDemo() {
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;
  if (!email || !password) redirect("/?demo=off");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("openDemo failed", error.message);
    redirect("/?demo=off");
  }
  redirect("/recipes");
}

/** The demo banner's "Sign up": leaves the demo first, since signed-in visitors can't open /signup. */
export async function leaveDemo() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/signup");
}

export async function signOut() {
  // the demo login is shared: a global sign-out would end every visitor's session
  const user = await getUser();
  const demo = user ? await isDemoUser(user.id) : false;
  const supabase = await createClient();
  await supabase.auth.signOut(demo ? { scope: "local" } : undefined);
  redirect(demo ? "/" : "/login");
}
