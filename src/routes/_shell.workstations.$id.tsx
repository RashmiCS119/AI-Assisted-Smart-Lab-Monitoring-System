import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MonitorPlay, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { Button } from "@/components/common/Button";
import {
  EmptyState,
  ServerErrorState,
  Skeleton,
} from "@/components/common/States";
import {
  ConnectionBadge,
  ErrorStateBadge,
  SeverityBadge,
} from "@/components/common/StatusBadge";
import { AIAnalysisPanel } from "@/components/errors/AIAnalysisPanel";
import { TracebackBlock } from "@/components/errors/TracebackBlock";
import { RemoteAssistancePanel } from "@/components/workstations/RemoteAssistancePanel";
import { ScreenPreview } from "@/components/workstations/ScreenPreview";
import { useErrorAlerts, useWorkstation } from "@/hooks/useLabData";
import { useSettings } from "@/hooks/useSettings";
import { resolveScreenUrl } from "@/lib/screens";
import { markErrorResolved } from "@/services/errorService";

export const Route = createFileRoute("/_shell/workstations/$id")({
  head: () => ({
    meta: [
      { title: "Workstation detail — LabMonitor" },
      {
        name: "description",
        content:
          "Screenshot monitoring, error details, traceback capture and remote assistance for a single student workstation.",
      },
      { property: "og:title", content: "Workstation detail — LabMonitor" },
      {
        property: "og:description",
        content:
          "Screenshot monitoring, error details, traceback capture and remote assistance for a single student workstation.",
      },
    ],
  }),
  component: WorkstationDetailPage,
  errorComponent: ({ error }) => (
    <div role="alert" className="p-4">
      <ServerErrorState message={error.message} />
    </div>
  ),
  notFoundComponent: () => (
    <EmptyState
      title="Workstation not found"
      description="No workstation with this identifier is configured in the laboratory."
    />
  ),
});

function WorkstationDetailPage() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const { settings } = useSettings();
  const {
    data: workstation,
    isLoading,
    isError,
    refetch,
  } = useWorkstation(id);
  const { data: errors } = useErrorAlerts();

  const activeError =
    (errors ?? []).find((e) => e.workstationId === id && !e.resolved) ?? null;

  const backLink = (
    <Link to="/workstations">
      <Button variant="secondary" size="sm">
        <ArrowLeft size={12} /> Back to workstations
      </Button>
    </Link>
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <Panel>
        <ServerErrorState onRetry={() => void refetch()} />
      </Panel>
    );
  }

  if (!workstation) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={id} description="Workstation detail" actions={backLink} />
        <Panel>
          <EmptyState
            title="Workstation not found"
            description={`No workstation named ${id} is configured in this laboratory bay.`}
          />
        </Panel>
      </div>
    );
  }

  const handleResolved = async (errorId: string) => {
    await markErrorResolved(errorId);
    await queryClient.invalidateQueries({ queryKey: ["errors"] });
    await queryClient.invalidateQueries({ queryKey: ["stats"] });
    await queryClient.invalidateQueries({ queryKey: ["workstations"] });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={workstation.id}
        description={`${workstation.host} · ${workstation.bay} · heartbeat ${workstation.lastHeartbeatLabel}`}
        badge={
          <span className="flex flex-wrap items-center gap-2">
            <ConnectionBadge status={workstation.status} />
            <ErrorStateBadge
              state={workstation.errorState}
              errorType={workstation.errorType}
            />
          </span>
        }
        actions={backLink}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader
            title="Screenshot monitoring"
            subtitle="Periodic screenshots uploaded by the student agent (~5 FPS). The latest captured frame is shown."
            icon={<MonitorPlay size={14} className="text-secondary" />}
            accent="secondary"
          />
          <div className="p-4">
            <ScreenPreview
              workstationId={workstation.id}
              state={workstation.screenState}
              imageUrl={resolveScreenUrl(workstation)}
              updatedLabel={`Last screenshot update: ${workstation.lastScreenUpdateLabel}`}
              size="detail"
            />
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Fact label="CPU Usage" value={workstation.cpuUsage != null ? `${workstation.cpuUsage}%` : "N/A"} />
              <Fact label="RAM Usage" value={workstation.ramUsage != null ? `${workstation.ramUsage}%` : "N/A"} />
              <Fact label="Disk Usage" value={workstation.diskUsage != null ? `${workstation.diskUsage}%` : "N/A"} />
              <Fact label="Operating System" value={workstation.osInfo ?? "Windows"} />
              <Fact label="IP Address" value={workstation.ipAddress ?? "N/A"} />
              <Fact label="Host Name" value={workstation.hostname ?? workstation.host} />
            </dl>

          </div>
        </Panel>

        <RemoteAssistancePanel
          workstationId={workstation.id}
          enabled={
            workstation.remoteAssistanceEnabled &&
            workstation.status === "ONLINE" &&
            settings.remoteAssistanceEnabled
          }
          confirmBeforeSend={settings.confirmRemoteActions}
        />
      </div>

      {activeError ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Error details"
              subtitle={`${activeError.errorType} detected at ${activeError.detectedAt}`}
              accent="danger"
            />
            <div className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={activeError.severity} />
                <span className="label-code text-muted-foreground">
                  {activeError.file}:{activeError.line}
                </span>
              </div>
              <p className="font-mono text-[13px] text-danger">
                {activeError.errorType}: {activeError.message}
              </p>
              {activeError.codeExcerpt ? (
                <div className="panel-inset px-3 py-2">
                  <p className="label-code text-muted-foreground">Code excerpt</p>
                  <pre className="mt-1 overflow-auto font-mono text-[12px] text-foreground">
                    {activeError.codeExcerpt}
                  </pre>
                </div>
              ) : null}
              <TracebackBlock traceback={activeError.traceback} />
            </div>
          </Panel>

          <AIAnalysisPanel
            error={activeError}
            onResolved={(errorId) => void handleResolved(errorId)}
          />
        </div>
      ) : (
        <Panel>
          <PanelHeader title="Error status" accent="primary" />
          <EmptyState
            positive
            icon={<ShieldCheck size={28} />}
            title="No active error"
            description={
              workstation.status === "OFFLINE"
                ? "This workstation is offline, so no error reports are being received."
                : "This workstation is executing without an uncaught traceback."
            }
          />
        </Panel>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel-inset px-3 py-2">
      <dt className="label-code text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-mono text-[12px] text-foreground">{value}</dd>
    </div>
  );
}
