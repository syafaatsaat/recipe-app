"use client";

// The pan form in its own sheet: from the editor's Pan list and the Your pans page.
// (The scale sheet shows the same form inside itself instead of stacking a dialog.)
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { PanResult } from "@/app/(app)/pans/actions";
import { SHEET_CLASS } from "@/components/recipes/view/scale-sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import type { PanOption } from "@/db/pans";
import type { PanFormValues } from "@/lib/pans/pan-form";
import { PanForm } from "./pan-form";

export function PanFormDialog({
  open,
  onOpenChange,
  title,
  initial,
  submit,
  submitLabel,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initial: PanFormValues;
  submit: (values: PanFormValues) => Promise<PanResult>;
  submitLabel: string;
  onSaved: (pan: PanOption) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-(--scrim) supports-backdrop-filter:backdrop-blur-none" />
        <DialogPrimitive.Content aria-describedby={undefined} className={SHEET_CLASS}>
          <div aria-hidden className="h-1 w-10 flex-none self-center rounded-full bg-input md:hidden" />
          <div className="-mb-1 flex items-center justify-between">
            <DialogPrimitive.Title className="text-lg">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className="-mr-2.5 size-11">
                <XIcon className="size-5" strokeWidth={1.8} />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {/* mounted only while open, so each opening starts from `initial` */}
          <PanForm initial={initial} submit={submit} submitLabel={submitLabel} onSaved={onSaved} />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
