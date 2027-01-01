import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = "default",
  loading = false,
}: {
  label: string;
  value: number | string;
  unit?: string;
  hint: string;
  icon: LucideIcon;
  tone?: "default" | "online" | "error" | "offline";
  loading?: boolean;
}) {
  const valueTone =
    tone === "online"
      ? "text-primary"
      : tone === "error"
        ? "text-danger"
        : tone === "offline"
          ? "text-offline"
          : "text-foreground";

  return (
    <div
      className={cn(
        "panel flex flex-col gap-2 p-3",
        tone === "error" && "border-danger-strong/60 bg-danger-strong/5",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="label-code text-muted-foreground">{label}</span>
        <Icon
          size={14}
          className={tone === "error" ? "text-danger" : "text-muted-foreground"}
        />
      </div>
      {loading ? (
        <div className="h-6 w-16 animate-pulse bg-surface-high" />
      ) : (
        <div className="flex items-baseline gap-2">
          <span className={cn("font-mono text-[22px] font-bold tabular", valueTone)}>
            {value}
          </span>
          {unit ? (
            <span className="label-code text-muted-foreground">{unit}</span>
          ) : null}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}
