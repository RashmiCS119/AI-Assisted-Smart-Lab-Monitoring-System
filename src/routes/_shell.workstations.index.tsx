import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/common/Button";
import { ServerErrorState, TableSkeleton } from "@/components/common/States";
import { WorkstationTable } from "@/components/workstations/WorkstationTable";
import { useWorkstations } from "@/hooks/useLabData";
import type { Workstation } from "@/types";

export const Route = createFileRoute("/_shell/workstations/")({
  head: () => ({
    meta: [
      { title: "Workstations — LabMonitor" },
      {
        name: "description",
        content:
          "Searchable inventory of every student workstation with connection, error and screenshot monitoring state.",
      },
      { property: "og:title", content: "Workstations — LabMonitor" },
      {
        property: "og:description",
        content:
          "Searchable inventory of every student workstation with connection, error and screenshot monitoring state.",
      },
    ],
  }),
  component: WorkstationsPage,
});

const PAGE_SIZE = 10;
type StatusFilter = "ALL" | "ONLINE" | "OFFLINE";
type ErrorFilter = "ALL" | "ERROR" | "HEALTHY";
type SortKey = "id" | "status" | "errorState";

function WorkstationsPage() {
  const { data, isLoading, isError, refetch } = useWorkstations();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [errorFilter, setErrorFilter] = useState<ErrorFilter>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("id");
  const [page, setPage] = useState(0);

  const all = useMemo(() => data ?? [], [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = all.filter((ws: Workstation) => {
      if (statusFilter !== "ALL" && ws.status !== statusFilter) return false;
      if (errorFilter === "ERROR" && ws.errorState !== "ERROR") return false;
      if (errorFilter === "HEALTHY" && ws.errorState !== "HEALTHY") return false;
      if (!q) return true;
      return (
        ws.id.toLowerCase().includes(q) ||
        ws.host.toLowerCase().includes(q) ||
        (ws.errorMessage ?? "").toLowerCase().includes(q)
      );
    });

    return [...rows].sort((a, b) => {
      if (sortKey === "status") return a.status.localeCompare(b.status);
      if (sortKey === "errorState") return a.errorState.localeCompare(b.errorState);
      return a.id.localeCompare(b.id);
    });
  }, [all, search, statusFilter, errorFilter, sortKey]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Workstations"
        description="Every configured student workstation in the laboratory bay, with live connection and error state."
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-outline p-3">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search PC ID, host or error…"
            aria-label="Search workstations"
            className="w-full max-w-xs border border-outline-strong bg-surface-lowest px-3 py-1.5 font-mono text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-secondary"
          />
          <Select
            label="Connection"
            value={statusFilter}
            options={["ALL", "ONLINE", "OFFLINE"]}
            onChange={(v) => {
              setStatusFilter(v as StatusFilter);
              setPage(0);
            }}
          />
          <Select
            label="Error state"
            value={errorFilter}
            options={["ALL", "ERROR", "HEALTHY"]}
            onChange={(v) => {
              setErrorFilter(v as ErrorFilter);
              setPage(0);
            }}
          />
          <Select
            label="Sort by"
            value={sortKey}
            options={["id", "status", "errorState"]}
            onChange={(v) => setSortKey(v as SortKey)}
          />
        </div>

        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <ServerErrorState onRetry={() => void refetch()} />
        ) : (
          <>
            <WorkstationTable workstations={rows} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline px-4 py-2">
              <span className="label-code text-muted-foreground">
                Showing {rows.length} of {filtered.length} workstations
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </Button>
                <span className="label-code tabular text-muted-foreground">
                  Page {safePage + 1} / {pageCount}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 label-code text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground outline-none focus:border-secondary"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}
