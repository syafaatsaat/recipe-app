"use client";

// The Your pans page's list (doc §8): add, edit and delete your own pans.
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addPan, removePan, updatePan } from "@/app/(app)/pans/actions";
import { Fractions } from "@/components/fractions";
import { PanDiagram } from "@/components/recipes/view/pan-diagram";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { PanOption } from "@/db/pans";
import { emptyPanForm, panToForm, type PanFormValues } from "@/lib/pans/pan-form";
import { panOptions, sizeText } from "@/lib/recipes/scale-view";
import { PanFormDialog } from "./pan-form-dialog";

type MyPan = PanOption & { recipeCount: number };
type Editing = { mode: "add" } | { mode: "edit"; pan: MyPan } | null;

const used = (n: number) => (n === 0 ? "Not used yet" : n === 1 ? "Used by 1 recipe" : `Used by ${n} recipes`);

export function PansManager({ pans }: { pans: MyPan[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<MyPan | null>(null);
  const [pending, startTransition] = useTransition();
  // drawings share one scale, as in the scale sheet
  const diagrams = new Map(pans.length ? panOptions(pans[0], pans, false).map((o) => [o.id, o.diagram]) : []);

  const initial: PanFormValues = editing?.mode === "edit" ? panToForm(editing.pan, "in") : emptyPanForm("in");

  function onDelete(p: MyPan) {
    startTransition(async () => {
      const r = await removePan(p.id);
      if (r?.error) return void toast.error(r.error);
      setDeleting(null);
      toast.success(`Deleted “${p.label}”`);
      router.refresh();
    });
  }

  return (
    <>
      {pans.length === 0 ? (
        <p className="border-t border-foreground py-6 text-[15px] text-muted-foreground">
          No pans of your own yet. Add the ones in your kitchen, and they’ll show up when you scale a recipe.
        </p>
      ) : (
        <ul className="flex flex-col border-t border-foreground lg:grid lg:grid-cols-2 lg:gap-x-10">
          {pans.map((p) => (
            <li key={p.id} className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-3 border-b border-border py-3">
              <PanDiagram diagram={diagrams.get(p.id) ?? { kind: "ring" }} />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[17px] leading-tight font-semibold">{p.label}</span>
                <span className="font-mono text-[11px] leading-[1.4] text-muted-foreground uppercase">
                  <Fractions text={[sizeText(p), used(p.recipeCount)].filter(Boolean).join(" · ")} />
                </span>
                <span className="flex gap-4 pt-1">
                  <button type="button" onClick={() => setEditing({ mode: "edit", pan: p })} className="min-h-11 text-[15px] text-signal hover:underline" aria-label={`Edit ${p.label}`}>
                    Edit
                  </button>
                  <button type="button" onClick={() => setDeleting(p)} className="min-h-11 text-[15px] text-muted-foreground hover:text-signal" aria-label={`Delete ${p.label}`}>
                    Delete
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button variant="outline" size="lg" className="mt-2 self-start" onClick={() => setEditing({ mode: "add" })}>
        <Plus className="size-5" strokeWidth={1.6} aria-hidden /> Add a pan
      </Button>

      <PanFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.mode === "edit" ? "Edit pan" : "Add a pan"}
        initial={initial}
        submit={(v) => (editing?.mode === "edit" ? updatePan(editing.pan.id, v) : addPan(v))}
        submitLabel={editing?.mode === "edit" ? "Save changes" : "Save pan"}
        onSaved={(pan) => {
          toast.success(editing?.mode === "edit" ? `Saved “${pan.label}”` : `Added “${pan.label}”`);
          setEditing(null);
          router.refresh();
        }}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.label}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && deleting.recipeCount > 0
                ? `${deleting.recipeCount === 1 ? "1 recipe uses" : `${deleting.recipeCount} recipes use`} this pan. ${deleting.recipeCount === 1 ? "It" : "They"} will have no pan, so scaling by pan stops until you pick another.`
                : "No recipes use this pan."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                if (deleting) onDelete(deleting);
              }}
            >
              {pending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
