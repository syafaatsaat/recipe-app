"use client";

import { useSearchParams } from "next/navigation";
import { useFormStatus } from "react-dom";
import { openDemo } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? "Opening the demo…" : "Open the demo"}
    </Button>
  );
}

/** Signs in to the read-only demo (doc §3.13). */
export function DemoButton() {
  return (
    <form action={openDemo} className="flex-1">
      <Submit />
    </form>
  );
}

/** After a failed "Open the demo" (no demo configured, or the account is missing). */
export function DemoOffNote() {
  const off = useSearchParams().get("demo") === "off";
  if (!off) return null;
  return (
    <p role="alert" className="text-[14px] text-signal-strong">
      The demo isn’t available right now. Sign up instead: it’s free.
    </p>
  );
}
