import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckCircle2,
  MonitorSmartphone,
  RefreshCw,
  Signal,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/common/Button";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { EmptyState, ServerErrorState, TableSkeleton } from "@/components/common/States";
import { StatusBadge } from "@/components/common/StatusBadge";
import { StatCard } from "@/components/dashboard/StatCard";
import { ErrorTable } from "@/components/errors/ErrorTable";
import { CodeEditorModal } from "@/components/errors/CodeEditorModal";
import { WorkstationTable } from "@/components/workstations/WorkstationTable";
import {
  useActivityLogs,
  useDashboardStats,
  useErrorAlerts,
  useWorkstations,
} from "@/hooks/useLabData";
import type { ErrorAlert } from "@/types";

export const Route = createFileRoute("/_shell/dashboard")({
  head: () => ({
    meta: [
      { title: "Laboratory Overview — LabMonitor" },
      {
        name: "description",
        content:
          "Instructor dashboard showing workstation health, active Python errors and recent laboratory activity.",
      },
      { property: "og:title", content: "Laboratory Overview — LabMonitor" },
      {
        property: "og:description",
        content:
          "Instructor dashboard showing workstation health, active Python errors and recent laboratory activity.",
      },
    ],
  }),
  component: DashboardPage,
});

type Filter = "ALL" | "ONLINE" | "ERRORS" | "HEALTHY" | "OFFLINE";

function DashboardPage() {
  const queryClient = useQueryClient();
  const stats = useDashboardStats();
  const workstations = useWorkstations();
  const errors = useErrorAlerts();
  const activity = useActivityLogs();

  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [editModalError, setEditModalError] = useState<ErrorAlert | null>(null);

  const all = workstations.data ?? [];
  const activeErrors = (errors.data ?? []).filter((e) => !e.resolved);

  const filtered = all
    .filter((ws) => {
      if (filter === "ONLINE") return ws.status === "ONLINE";
      if (filter === "OFFLINE") return ws.status === "OFFLINE";
      if (filter === "ERRORS") return ws.errorState === "ERROR";
      if (filter === "HEALTHY") return ws.errorState === "HEALTHY";
      return true;
    })
    .filter((ws) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        ws.id.toLowerCase().includes(q) ||
        (ws.errorMessage ?? "").toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  const counts: Record<Filter, number> = {
    ALL: all.length,
    ONLINE: all.filter((w) => w.status === "ONLINE").length,
    ERRORS: all.filter((w) => w.errorState === "ERROR").length,
    HEALTHY: all.filter((w) => w.errorState === "HEALTHY").length,
    OFFLINE: all.filter((w) => w.status === "OFFLINE").length,
  };

  const refresh = () => void queryClient.invalidateQueries();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Laboratory overview"
        badge={<StatusBadge tone="online" label={stats.data?.bay ?? "Bay 304"} />}
        description="Workstation health, error triage and screenshot-based monitoring for connected student workstations."
        actions={
          <>
            <Button variant="secondary" onClick={refresh}>
              <RefreshCw size={12} /> Refresh workstations
            </Button>
            <Button
              variant="alert"
              onClick={() => setFilter("ERRORS")}
              disabled={activeErrors.length === 0}
            >
              Quick error triage ({activeErrors.length} active)
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total workstations"
          value={stats.data?.total ?? 0}
          unit="Allocated"
          hint="Lab Bay 304 capacity"
          icon={MonitorSmartphone}
          loading={stats.isLoading}
        />
        <StatCard
          label="Online"
          value={stats.data?.online ?? 0}
          unit="< 5s heartbeat"
          hint="Screenshot update stream active"
          icon={Signal}
          tone="online"
          loading={stats.isLoading}
        />
        <StatCard
          label="Active errors"
          value={stats.data?.activeErrors ?? 0}
          unit="Attention req"
          hint="Uncaught tracebacks detected"
          icon={AlertCircle}
          tone="error"
          loading={stats.isLoading}
        />
        <StatCard
          label="Healthy"
          value={stats.data?.healthy ?? 0}
          unit="No active faults"
          hint="Execution nominal"
          icon={CheckCircle2}
          tone="online"
          loading={stats.isLoading}
        />
        <StatCard
          label="Offline"
          value={stats.data?.offline ?? 0}
          unit="> 60s timeout"
          hint="No recent heartbeat"
          icon={WifiOff}
          tone="offline"
          loading={stats.isLoading}
        />
      </div>

      <Panel>
        <PanelHeader
          title={`Active errors (${activeErrors.length} detected)`}
          subtitle="Automatic Python traceback capture"
          accent="danger"
        />
        {errors.isLoading ? (
          <TableSkeleton rows={3} />
        ) : errors.isError ? (
          <ServerErrorState onRetry={() => void errors.refetch()} />
        ) : (
          <ErrorTable errors={activeErrors} onEditCode={(err) => setEditModalError(err)} />
        )}
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline p-3">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(counts) as Filter[]).map((key) => (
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
                {key} ({counts[key]})
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by PC ID (e.g. PC-01) or error…"
            aria-label="Search workstations"
            className="w-full max-w-xs border border-outline-strong bg-surface-lowest px-3 py-1.5 font-mono text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-secondary"
          />
        </div>
        {workstations.isLoading ? (
          <TableSkeleton />
        ) : workstations.isError ? (
          <ServerErrorState onRetry={() => void workstations.refetch()} />
        ) : (
          <>
            <WorkstationTable workstations={filtered} />
            <p className="border-t border-outline px-4 py-2 label-code text-muted-foreground">
              Showing {filtered.length} of {all.length} configured workstations ·
              Screenshot polling ~5 FPS
            </p>
          </>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Recent laboratory activity"
          subtitle="Latest session events"
        />
        {activity.isLoading ? (
          <TableSkeleton rows={4} />
        ) : (activity.data ?? []).length === 0 ? (
          <EmptyState title="No activity recorded yet" />
        ) : (
          <ul className="flex flex-col">
            {(activity.data ?? []).slice(0, 6).map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-center gap-3 border-b border-outline/60 px-4 py-2 last:border-0"
              >
                <span className="label-code tabular text-muted-foreground">
                  {log.time}
                </span>
                <StatusBadge
                  dot={false}
                  tone={
                    log.status === "FAULT"
                      ? "error"
                      : log.status === "OK"
                        ? "online"
                        : "info"
                  }
                  label={log.event.replace(/_/g, " ")}
                />
                <span className="font-mono text-[12px] text-secondary">
                  {log.workstationId}
                </span>
                <span className="text-[12px] text-muted-foreground">
                  {log.description}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {editModalError && (
        <CodeEditorModal
          isOpen={!!editModalError}
          workstationId={editModalError.workstationId}
          filePath={editModalError.file}
          lineNum={editModalError.line}
          onClose={() => setEditModalError(null)}
          onSuccess={() => {
            void queryClient.invalidateQueries();
          }}
        />
      )}
    </div>
  );
}
