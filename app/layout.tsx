import type { Metadata } from "next";
import { Archivo, Martian_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Doc §8 (direction L): Archivo for text, headings and caps labels (the wdth axis gives
// the wide caps), Martian Mono for every number. Both SIL OFL, self-hosted by next/font
// at build time.
const sans = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const mono = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Recipes", template: "%s · Recipes" },
  description: "Save, scale and convert your recipes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      {/* Extensions such as Grammarly add attributes to <body> before React hydrates.
          This silences only <body>'s own attributes, not its children. */}
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
