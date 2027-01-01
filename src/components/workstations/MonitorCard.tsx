import { Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { ConnectionBadge, ErrorStateBadge } from "@/components/common/StatusBadge";
import { ScreenPreview } from "@/components/workstations/ScreenPreview";
import { resolveScreenUrl } from "@/lib/screens";
import type { Workstation } from "@/types";

export function MonitorCard({ workstation: ws }: { workstation: Workstation }) {
  return (
    <article className="panel flex flex-col">
      <div className="flex items-center justify-between border-b border-outline px-3 py-2">
        <span className="font-mono text-[13px] font-bold text-foreground">
          {ws.id}
        </span>
        <ConnectionBadge status={ws.status} />
      </div>

      <div className="p-3">
        <ScreenPreview
          workstationId={ws.id}
          state={ws.screenState}
          imageUrl={resolveScreenUrl(ws)}
          updatedLabel={ws.lastScreenUpdateLabel}
        />
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-outline px-3 py-2">
        <div className="flex flex-col gap-1">
          <ErrorStateBadge state={ws.errorState} errorType={ws.errorType} />
          <span className="label-code tabular text-muted-foreground">
            Heartbeat: {ws.lastHeartbeatLabel}
          </span>
        </div>
        <Link to="/workstations/$id" params={{ id: ws.id }}>
          <Button variant={ws.errorState === "ERROR" ? "alert" : "secondary"} size="sm">
            Open
          </Button>
        </Link>
      </div>
    </article>
  );
}
