import { leaveDemo } from "@/app/(auth)/actions";
import { getUser, isDemoUser } from "@/lib/auth";

/** Shown across the app for the read-only demo account (doc §3.13). */
export async function DemoBanner() {
  const user = await getUser();
  if (!user || !(await isDemoUser(user.id))) return null;
  return (
    <div className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-[10px] border border-dashed border-input px-3.5 py-2.5">
      <p className="flex items-center gap-2 text-[13.5px] leading-snug text-muted-foreground">
        <span aria-hidden className="size-2 flex-none rounded-full bg-signal shadow-(--glow)" />
        <span>
          <span className="caps-label text-foreground">Demo</span> Look around: changes aren’t saved.
        </span>
      </p>
      <form action={leaveDemo}>
        <button type="submit" className="min-h-11 text-[14px] font-semibold whitespace-nowrap text-signal hover:underline">
          Sign up
        </button>
      </form>
    </div>
  );
}
