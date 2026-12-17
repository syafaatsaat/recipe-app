"use client";

// A photo you can tap to see whole (doc §8, "Photo treatment"). The page keeps the
// cropped preview; the viewer shows the full image on the dark display colour.
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";
import { cn } from "cn";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Photo, type PhotoProps } from "./photo";

export function ViewablePhoto({ className, ...props }: PhotoProps) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!props.src || failed) return <Photo {...props} className={className} />;
  const label = props.alt ? `Open photo: ${props.alt}` : "Open photo";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="group relative block w-full cursor-zoom-in outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Photo {...props} onFailed={() => setFailed(true)} className={cn("block", className)} />
        </button>
      </DialogPrimitive.Trigger>
      <DialogPortal>
        <DialogOverlay className="bg-display supports-backdrop-filter:backdrop-blur-none" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 p-4 outline-none data-open:animate-in data-open:fade-in data-closed:animate-out data-closed:fade-out"
          onClick={() => setOpen(false)}
        >
          <DialogPrimitive.Title className="sr-only">{props.alt || "Photo"}</DialogPrimitive.Title>
          <DialogPrimitive.Close asChild>
            <button
              type="button"
              aria-label="Close photo"
              className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full text-display-muted outline-none hover:text-[#ECEAE4] focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <XIcon className="size-6" strokeWidth={1.8} />
            </button>
          </DialogPrimitive.Close>
          {/* eslint-disable-next-line @next/next/no-img-element -- the full upload, or the source's link */}
          <img
            src={props.src}
            width={props.width ?? undefined}
            height={props.height ?? undefined}
            alt={props.alt ?? ""}
            referrerPolicy={props.imported ? "no-referrer" : undefined}
            className="max-h-[calc(100dvh-7rem)] w-auto max-w-full object-contain"
          />
          {props.alt && <p className={cn("max-w-prose text-center text-sm text-display-muted")}>{props.alt}</p>}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
