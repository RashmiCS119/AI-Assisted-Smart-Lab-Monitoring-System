import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import {
  CardGridSkeleton,
  EmptyState,
  ServerErrorState,
} from "@/components/common/States";
import { StatusBadge } from "@/components/common/StatusBadge";
import { MonitorCard } from "@/components/workstations/MonitorCard";
import { useWorkstations } from "@/hooks/useLabData";

export const Route = createFileRoute("/_shell/monitoring")({
  head: () => ({
    meta: [
      { title: "Live Monitoring — LabMonitor" },
      {
        name: "description",
        content:
          "Screenshot-based live monitoring grid showing the latest captured frame from each student workstation.",
      },
      { property: "og:title", content: "Live Monitoring — LabMonitor" },
      {
        property: "og:description",
        content:
          "Screenshot-based live monitoring grid showing the latest captured frame from each student workstation.",
      },
    ],
  }),
  component: MonitoringPage,
});

type Filter = "ALL" | "ONLINE" | "ERROR" | "OFFLINE";

function MonitoringPage() {
  const { data, isLoading, isError, refetch } = useWorkstations();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");

  const workstations = (data ?? [])
    .filter((ws) => {
      if (filter === "ONLINE") return ws.status === "ONLINE";
      if (filter === "OFFLINE") return ws.status === "OFFLINE";
      if (filter === "ERROR") return ws.errorState === "ERROR";
      return true;
    })
    .filter((ws) =>
      search.trim() ? ws.id.toLowerCase().includes(search.trim().toLowerCase()) : true,
    );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Live monitoring"
        badge={<StatusBadge tone="info" label="Screenshot updates active" />}
        description="Latest screen captures uploaded by the student agent. Screenshot-based monitoring at approximately 5 frames per second — no video streaming."
      />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1">
            {(["ALL", "ONLINE", "ERROR", "OFFLINE"] as Filter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1.5 label-code transition-colors ${
                  filter === key
                    ? "bg-surface-high text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {key}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PC ID…"
            aria-label="Search workstations"
            className="w-full max-w-xs border border-outline-strong bg-surface-lowest px-3 py-1.5 font-mono text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-secondary"
          />
        </div>
      </Panel>

      {isLoading ? (
        <CardGridSkeleton />
      ) : isError ? (
        <Panel>
          <ServerErrorState onRetry={() => void refetch()} />
        </Panel>
      ) : workstations.length === 0 ? (
        <Panel>
          <EmptyState title="No workstations match the current filter" />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {workstations.map((ws) => (
            <MonitorCard key={ws.id} workstation={ws} />
          ))}
        </div>
      )}
    </div>
  );
}
