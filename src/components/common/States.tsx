import { CheckCircle2, Inbox, RefreshCw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-surface-high/60", className)} />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function CardGridSkeleton({ cards = 8 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: cards }, (_, i) => (
        <Skeleton key={i} className="h-56 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  positive = false,
  icon,
}: {
  title: string;
  description?: string;
  positive?: boolean;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className={positive ? "text-primary" : "text-muted-foreground"}>
        {icon ?? (positive ? <CheckCircle2 size={28} /> : <Inbox size={28} />)}
      </span>
      <p
        className={cn(
          "label-code font-bold",
          positive ? "text-primary" : "text-foreground",
        )}
      >
        {title}
      </p>
      {description ? (
        <p className="max-w-sm text-[12px] text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export function ServerErrorState({
  message = "Unable to connect to LabMonitor server",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <WifiOff className="text-danger-strong" size={28} />
      <p className="label-code font-bold text-danger">{message}</p>
      <p className="max-w-sm text-[12px] text-muted-foreground">
        The backend service is unreachable. Check the server connection and try
        again.
      </p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={12} /> Retry
        </Button>
      ) : null}
    </div>
  );
}
