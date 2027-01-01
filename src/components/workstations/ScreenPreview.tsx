import { useState, useEffect } from "react";
import { MonitorOff, MonitorPlay, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScreenState } from "@/types";
import { Skeleton } from "@/components/common/States";

/**
 * Screenshot-based screen preview.
 * The student agent periodically uploads JPEG frames (~5 FPS); this component
 * renders whatever frame the backend last provided. It is intentionally
 * source-agnostic so real frame data can be passed in later.
 */
export interface ScreenPreviewProps {
  workstationId: string;
  state: ScreenState;
  imageUrl?: string | undefined;
  loading?: boolean;
  updatedLabel: string;
  className?: string;
  size?: "card" | "detail";
}

export function ScreenPreview({
  workstationId,
  state,
  imageUrl,
  loading = false,
  updatedLabel,
  className,
  size = "card",
}: ScreenPreviewProps) {
  const isDetail = size === "detail";
  const [t, setT] = useState<number>(() => Date.now());

  useEffect(() => {
    if (state === "UNAVAILABLE" || !imageUrl) return;
    const timer = setInterval(() => {
      setT(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, [imageUrl, state]);

  const finalSrc = imageUrl
    ? `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}t=${t}`
    : undefined;

  return (
    <div className={cn("panel-inset relative overflow-hidden", className)}>
      <div
        className={cn(
          "relative w-full bg-surface-lowest",
          isDetail ? "aspect-[16/10]" : "aspect-video",
        )}
      >
        {loading ? (
          <Skeleton className="absolute inset-0" />
        ) : state === "UNAVAILABLE" || !imageUrl ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-offline">
            <MonitorOff size={isDetail ? 32 : 20} />
            <p className="label-code">Screen preview unavailable</p>
            <p className="text-[11px] text-muted-foreground">{updatedLabel}</p>
          </div>
        ) : (
          <img
            src={finalSrc}
            alt={`Latest captured screen frame from ${workstationId}`}
            loading="eager"
            width={1280}
            height={800}
            className={cn(
              "absolute inset-0 h-full w-full object-cover object-top",
              state === "STALE" && "opacity-50 grayscale",
            )}
          />
        )}

        {state === "STALE" && !loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="border border-warning bg-surface-lowest/85 px-2 py-1 label-code text-warning">
              Stale frame — awaiting next screenshot
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline bg-surface-low px-2 py-1.5">
        <span className="inline-flex items-center gap-1.5 label-code text-secondary">
          {state === "UNAVAILABLE" ? (
            <MonitorOff size={12} />
          ) : (
            <MonitorPlay size={12} />
          )}
          {state === "UNAVAILABLE"
            ? "No screenshot feed"
            : "Screenshot monitoring · ~5 FPS"}
        </span>
        <span className="inline-flex items-center gap-1.5 label-code tabular text-muted-foreground">
          <RefreshCw size={11} />
          {updatedLabel}
        </span>
      </div>
    </div>
  );
}
