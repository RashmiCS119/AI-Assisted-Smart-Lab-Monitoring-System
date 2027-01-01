import { cn } from "@/lib/utils";
import type { ConnectionStatus, ErrorState, Severity } from "@/types";

type Tone = "online" | "error" | "warning" | "offline" | "info";

const toneClass: Record<Tone, string> = {
  online: "border-primary text-primary bg-primary/10",
  error: "border-danger-strong text-danger bg-danger-strong/15",
  warning: "border-warning text-warning bg-warning/10",
  offline: "border-outline-strong text-offline bg-surface-high/40",
  info: "border-secondary text-secondary bg-secondary/10",
};

const dotClass: Record<Tone, string> = {
  online: "bg-primary",
  error: "bg-danger-strong",
  warning: "bg-warning",
  offline: "bg-offline",
  info: "bg-secondary",
};

export function StatusBadge({
  tone,
  label,
  dot = true,
  className,
}: {
  tone: Tone;
  label: string;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 border px-1.5 py-0.5 label-code",
        toneClass[tone],
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5", dotClass[tone])} /> : null}
      {label}
    </span>
  );
}

export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  return (
    <StatusBadge
      tone={status === "ONLINE" ? "online" : "offline"}
      label={status}
    />
  );
}

export function ErrorStateBadge({
  state,
  errorType,
}: {
  state: ErrorState;
  errorType?: string | undefined;
}) {
  if (state === "ERROR") {
    return <StatusBadge tone="error" label={errorType ?? "ERROR"} />;
  }
  if (state === "WARNING") return <StatusBadge tone="warning" label="WARNING" />;
  if (state === "DISCONNECTED") {
    return <StatusBadge tone="offline" label="DISCONNECTED" />;
  }
  return <StatusBadge tone="online" label="HEALTHY" />;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const tone: Tone =
    severity === "CRITICAL" ? "error" : severity === "HIGH" ? "warning" : "info";
  return <StatusBadge tone={tone} label={severity} dot={false} />;
}

export function StatusDot({
  tone,
  pulse = false,
}: {
  tone: Tone;
  pulse?: boolean;
}) {
  return (
    <span
      className={cn("h-2 w-2 shrink-0", dotClass[tone], pulse && "animate-pulse")}
    />
  );
}
