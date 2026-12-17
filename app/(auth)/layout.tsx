import Link from "next/link";
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-6 py-12">
      <Link href="/" className="caps-label self-start text-muted-foreground no-underline hover:text-foreground">
        Recipes
      </Link>
      {children}
    </main>
  );
}
