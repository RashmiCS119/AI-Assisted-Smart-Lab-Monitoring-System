import { Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { EmptyState } from "@/components/common/States";
import { ConnectionBadge, ErrorStateBadge } from "@/components/common/StatusBadge";
import type { Workstation } from "@/types";

const COLUMNS = [
  "Workstation ID",
  "Connection",
  "Error state",
  "Heartbeat",
  "Screen stream",
  "Remote assist",
  "Action",
];

export function WorkstationTable({
  workstations,
}: {
  workstations: Workstation[];
}) {
  if (workstations.length === 0) {
    return (
      <EmptyState
        title="No workstations match the current filters"
        description="Adjust the search term or status filter to see more results."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[940px] border-collapse text-left">
        <thead>
          <tr className="border-b border-outline">
            {COLUMNS.map((h) => (
              <th
                key={h}
                className="px-4 py-2 label-code font-bold text-muted-foreground"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {workstations.map((ws) => (
            <WorkstationRow key={ws.id} workstation={ws} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function WorkstationRow({ workstation: ws }: { workstation: Workstation }) {
  const offline = ws.status === "OFFLINE";

  return (
    <tr className="border-b border-outline/60 transition-colors last:border-0 hover:bg-surface-high/40">
      <td className="px-4 py-3">
        <p className="font-mono text-[12px] font-bold text-foreground">{ws.id}</p>
        <p className="label-code text-muted-foreground">{ws.host}</p>
      </td>
      <td className="px-4 py-3">
        <ConnectionBadge status={ws.status} />
      </td>
      <td className="px-4 py-3">
        <ErrorStateBadge state={ws.errorState} errorType={ws.errorType} />
      </td>
      <td className="px-4 py-3 label-code tabular text-muted-foreground">
        {ws.lastHeartbeatLabel}
      </td>
      <td className="px-4 py-3 label-code text-muted-foreground">
        {offline
          ? "Unavailable"
          : ws.screenState === "STALE"
            ? "Stale frame"
            : "Active (~5 FPS)"}
      </td>
      <td className="px-4 py-3 label-code text-muted-foreground">
        {ws.remoteAssistanceEnabled ? "Enabled" : "Disabled"}
      </td>
      <td className="px-4 py-3">
        <Link to="/workstations/$id" params={{ id: ws.id }}>
          <Button
            variant={ws.errorState === "ERROR" ? "alert" : "secondary"}
            size="sm"
          >
            {ws.errorState === "ERROR" ? "Triage / assist" : "View"}
          </Button>
        </Link>
      </td>
    </tr>
  );
}
