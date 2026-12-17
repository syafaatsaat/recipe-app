"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function Item({ no, title, hint, href }: { no: string; title: string; hint: string; href?: string }) {
  const body = (
    <span className="flex w-full items-start justify-between gap-3">
      <span className="flex flex-col">
        <span className="text-[15px] font-medium">{title}</span>
        <span className="text-[13px] text-muted-foreground">{hint}</span>
      </span>
      <span aria-hidden className="pt-0.5 font-mono text-[11px] font-medium text-muted-foreground">{no}</span>
    </span>
  );
  return href ? (
    <DropdownMenuItem asChild className="py-2">
      <Link href={href}>{body}</Link>
    </DropdownMenuItem>
  ) : (
    <DropdownMenuItem disabled className="py-2">
      {body}
    </DropdownMenuItem>
  );
}

export function NewRecipeMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="caps-label indent-[0.14em] text-xs">
          <Plus data-icon="inline-start" strokeWidth={2} />
          New
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 border border-foreground p-1.5">
        <Item no="01" title="Import from a link" hint="Most recipe sites work" href="/recipes/import" />
        <Item no="02" title="Paste recipe text" hint="From a blog, a note or an email" href="/recipes/import?paste=1" />
        <Item no="03" title="Write from scratch" hint="Type it line by line" href="/recipes/new" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
