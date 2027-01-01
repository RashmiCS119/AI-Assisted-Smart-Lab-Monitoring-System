import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <section className={cn("panel", className)}>{children}</section>;
}

export function PanelHeader({
  title,
  subtitle,
  icon,
  actions,
  accent = "primary",
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  accent?: "primary" | "danger" | "secondary";
}) {
  const accentClass =
    accent === "danger"
      ? "bg-danger-strong"
      : accent === "secondary"
        ? "bg-secondary"
        : "bg-primary";

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
      <div className="flex items-center gap-3">
        <span className={cn("h-2.5 w-2.5 shrink-0", accentClass)} />
        {icon}
        <div className="min-w-0">
          <h2 className="label-code font-bold text-foreground">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
