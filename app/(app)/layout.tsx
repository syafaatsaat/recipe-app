import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu } from "@/components/account-menu";
import { DemoBanner } from "@/components/demo-banner";

// Signed-in area. proxy.ts redirects signed-out visitors; each page still checks
// the user itself (lib/auth.ts) because the proxy is not a security boundary.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
      <header className="flex h-16 items-center justify-between px-4">
        <Link href="/recipes" className="caps-label px-2 text-muted-foreground no-underline hover:text-foreground">
          Recipes
        </Link>
        <Suspense fallback={<div className="size-11" />}>
          <AccountMenu />
        </Suspense>
      </header>
      <Suspense>
        <DemoBanner />
      </Suspense>
      {children}
    </div>
  );
}
