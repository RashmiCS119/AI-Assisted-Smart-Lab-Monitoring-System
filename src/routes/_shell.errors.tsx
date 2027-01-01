import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { EmptyState, ServerErrorState, TableSkeleton } from "@/components/common/States";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ErrorTable } from "@/components/errors/ErrorTable";
import { AIAnalysisPanel } from "@/components/errors/AIAnalysisPanel";
import { CodeEditorModal } from "@/components/errors/CodeEditorModal";
import { TracebackBlock } from "@/components/errors/TracebackBlock";
import { useErrorAlerts } from "@/hooks/useLabData";
import { useQueryClient } from "@tanstack/react-query";
import { markErrorResolved } from "@/services/errorService";
import type { ErrorAlert, Severity } from "@/types";

export const Route = createFileRoute("/_shell/errors")({
  head: () => ({
    meta: [
      { title: "Error Alerts — LabMonitor" },
      {
        name: "description",
        content:
          "Active Python error alerts detected across the laboratory, with traceback capture and AI-assisted analysis.",
      },
      { property: "og:title", content: "Error Alerts — LabMonitor" },
      {
        property: "og:description",
        content:
          "Active Python error alerts detected across the laboratory, with traceback capture and AI-assisted analysis.",
      },
    ],
  }),
  component: ErrorAlertsPage,
});

type SeverityFilter = "ALL" | Severity;

function ErrorAlertsPage() {
  const { data, isLoading, isError, refetch } = useErrorAlerts();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState<SeverityFilter>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editModalError, setEditModalError] = useState<ErrorAlert | null>(null);

  const active = useMemo(
    () => (data ?? []).filter((e: ErrorAlert) => !e.resolved),
    [data],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return active.filter((e) => {
      if (severity !== "ALL" && e.severity !== severity) return false;
      if (!q) return true;
      return (
        e.workstationId.toLowerCase().includes(q) ||
        e.errorType.toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q) ||
        e.file.toLowerCase().includes(q)
      );
    });
  }, [active, search, severity]);

  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0];

  const handleResolved = async (id: string) => {
    await markErrorResolved(id);
    await queryClient.invalidateQueries({ queryKey: ["errors"] });
    await queryClient.invalidateQueries({ queryKey: ["stats"] });
    setSelectedId(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Error Alerts"
        description="Uncaught Python exceptions reported by student workstation agents in this laboratory session."
        badge={
          <StatusBadge
            tone={active.length > 0 ? "error" : "online"}
            label={`${active.length} active`}
          />
        }
      />

      <Panel>
        <PanelHeader
          title="Active error alerts"
          subtitle="Search by workstation, error type, message or source file."
          accent={active.length > 0 ? "danger" : "primary"}
          icon={<AlertTriangle size={14} className="text-danger" />}
        />

        <div className="flex flex-wrap items-center gap-2 border-b border-outline p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search errors…"
            aria-label="Search errors"
            className="min-w-0 flex-1 border border-outline bg-surface-lowest px-2 py-1.5 font-mono text-[12px] text-foreground placeholder:text-muted-foreground focus:border-secondary focus:outline-none"
          />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as SeverityFilter)}
            aria-label="Filter by severity"
            className="border border-outline bg-surface-lowest px-2 py-1.5 label-code text-foreground focus:border-secondary focus:outline-none"
          >
            <option value="ALL">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
          </select>
        </div>

        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : isError ? (
          <ServerErrorState onRetry={() => void refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            positive={active.length === 0}
            title={
              active.length === 0
                ? "No active errors"
                : "No errors match the current filters"
            }
            description={
              active.length === 0
                ? "All monitored workstations are executing without uncaught tracebacks."
                : "Adjust the search text or severity filter to see more alerts."
            }
          />
        ) : (
          <div onClickCapture={(e) => {
            const row = (e.target as HTMLElement).closest("tr[data-error-id]");
            if (row) setSelectedId(row.getAttribute("data-error-id"));
          }}>
            <ErrorTable errors={filtered} onEditCode={(err) => setEditModalError(err)} />
          </div>
        )}
      </Panel>

      {selected ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeader
              title={`Traceback · ${selected.workstationId}`}
              subtitle={`${selected.errorType}: ${selected.message} · ${selected.file}:${selected.line} · detected ${selected.detectedAt}`}
              accent="danger"
            />
            <div className="p-4">
              <TracebackBlock traceback={selected.traceback} />
            </div>
          </Panel>
          <AIAnalysisPanel
            error={selected}
            onResolved={(id) => void handleResolved(id)}
          />
        </div>
      ) : null}

      {editModalError && (
        <CodeEditorModal
          isOpen={!!editModalError}
          workstationId={editModalError.workstationId}
          filePath={editModalError.file}
          lineNum={editModalError.line}
          onClose={() => setEditModalError(null)}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ["errors"] });
            void queryClient.invalidateQueries({ queryKey: ["workstations"] });
            void queryClient.invalidateQueries({ queryKey: ["stats"] });
          }}
        />
      )}
    </div>
  );
}
