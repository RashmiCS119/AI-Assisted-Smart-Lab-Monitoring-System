import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import {
  EmptyState,
  ServerErrorState,
  TableSkeleton,
} from "@/components/common/States";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useActivityLogs } from "@/hooks/useLabData";

export const Route = createFileRoute("/_shell/activity")({
  head: () => ({
    meta: [
      { title: "Activity Logs — LabMonitor" },
      {
        name: "description",
        content:
          "Chronological record of laboratory session events: connections, error detections, screen views and remote assistance actions.",
      },
      { property: "og:title", content: "Activity Logs — LabMonitor" },
      {
        property: "og:description",
        content:
          "Chronological record of laboratory session events: connections, error detections and remote assistance actions.",
      },
    ],
  }),
  component: ActivityPage,
});

function ActivityPage() {
  const { data, isLoading, isError, refetch } = useActivityLogs();
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("ALL");

  const logs = (data ?? []).filter((log) => {
    if (eventFilter !== "ALL" && log.event !== eventFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      log.workstationId.toLowerCase().includes(q) ||
      log.description.toLowerCase().includes(q)
    );
  });

  const eventTypes = ["ALL", ...new Set((data ?? []).map((l) => l.event))];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Activity logs"
        description="Session events recorded by the LabMonitor server for this laboratory bay."
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-outline p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PC ID or description…"
            aria-label="Search activity logs"
            className="w-full max-w-xs border border-outline-strong bg-surface-lowest px-3 py-1.5 font-mono text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-secondary"
          />
          <label className="flex items-center gap-2 label-code text-muted-foreground">
            Event
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground outline-none focus:border-secondary"
            >
              {eventTypes.map((ev) => (
                <option key={ev} value={ev}>
                  {ev.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <ServerErrorState onRetry={() => void refetch()} />
        ) : logs.length === 0 ? (
          <EmptyState title="No activity matches the current filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-outline">
                  {["Time", "PC ID", "Event", "Status", "Description"].map((h) => (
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
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-outline/60 last:border-0 hover:bg-surface-high/40"
                  >
                    <td className="px-4 py-2.5 label-code tabular text-muted-foreground">
                      {log.time}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-secondary">
                      {log.workstationId}
                    </td>
                    <td className="px-4 py-2.5 label-code text-foreground">
                      {log.event.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        dot={false}
                        tone={
                          log.status === "FAULT"
                            ? "error"
                            : log.status === "OK"
                              ? "online"
                              : "info"
                        }
                        label={log.status}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-muted-foreground">
                      {log.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
