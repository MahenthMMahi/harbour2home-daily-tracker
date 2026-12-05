import type { Fish } from "../../shared/types";
import { cn } from "@/lib/cn";

export function FishChips({
  fish,
  value,
  onChange
}: {
  fish: Fish[];
  value: string;
  onChange: (id: string) => void;
}) {
  const active = fish.filter((f) => f.active);
  if (!active.length) {
    return <p className="text-sm text-muted-foreground">No active fish. Add types in Fish Master.</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {active.map((f) => (
        <button
          type="button"
          key={f.id}
          onClick={() => onChange(f.id)}
          className={cn(
            "min-h-12 rounded-2xl border px-3 py-2 text-left",
            value === f.id ? "border-ocean bg-ocean/10 text-navy dark:text-white" : "border-border bg-card"
          )}
        >
          <div className="text-sm font-bold">{f.name}</div>
          <div className="text-xs text-muted-foreground">{f.malayalamName}</div>
        </button>
      ))}
    </div>
  );
}
