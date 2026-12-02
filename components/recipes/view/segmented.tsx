import { cn } from "cn";

/** A recessed switch (doc §8, direction L): the unit switch and the sheet's tabs. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  role = "group",
  className,
}: {
  label: string;
  options: readonly { value: T; label: string; controls?: string }[];
  value: T;
  onChange: (v: T) => void;
  /** "tablist" for the sheet's tabs */
  role?: "group" | "tablist";
  className?: string;
}) {
  const tabs = role === "tablist";
  return (
    <div role={role} aria-label={label} className={cn("recessed flex rounded-[10px] p-[3px]", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-controls={tabs ? o.controls : undefined}
            aria-pressed={tabs ? undefined : on}
            onClick={() => onChange(o.value)}
            className={cn(
              "caps-label h-[38px] min-w-16 flex-1 rounded-[7px] px-3.5 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              on ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.25)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
