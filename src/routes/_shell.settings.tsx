import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/common/Button";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useSettings } from "@/hooks/useSettings";
import { API_BASE_URL, USE_MOCK_DATA } from "@/services/api";

export const Route = createFileRoute("/_shell/settings")({
  head: () => ({
    meta: [
      { title: "Settings — LabMonitor" },
      {
        name: "description",
        content:
          "Configure monitoring intervals, remote assistance confirmation, dashboard defaults and alert preferences.",
      },
      { property: "og:title", content: "Settings — LabMonitor" },
      {
        property: "og:description",
        content:
          "Configure monitoring intervals, remote assistance confirmation and dashboard defaults.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { settings, update, reset } = useSettings();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Settings"
        description="Preferences are stored locally in this build and will be persisted through the backend later."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              reset();
              toast.success("Settings restored to defaults");
            }}
          >
            Restore defaults
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Monitoring" />
          <div className="flex flex-col">
            <Toggle
              label="Monitoring enabled"
              hint="Collect heartbeats and screenshots from student agents."
              checked={settings.monitoringEnabled}
              onChange={(v) => update("monitoringEnabled", v)}
            />
            <Row
              label="Screen update interval"
              hint="Screenshot capture cadence requested from the agent."
            >
              <select
                value={settings.screenUpdateIntervalMs}
                onChange={(e) =>
                  update("screenUpdateIntervalMs", Number(e.target.value))
                }
                className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground"
              >
                <option value={200}>200 ms (~5 FPS)</option>
                <option value={500}>500 ms (~2 FPS)</option>
                <option value={1000}>1000 ms (~1 FPS)</option>
              </select>
            </Row>
            <Toggle
              label="Auto refresh"
              hint="Automatically refresh workstation data."
              checked={settings.autoRefresh}
              onChange={(v) => update("autoRefresh", v)}
            />
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Remote assistance" accent="secondary" />
          <div className="flex flex-col">
            <Toggle
              label="Remote assistance enabled"
              hint="Allow click, text, key and hotkey actions to be sent."
              checked={settings.remoteAssistanceEnabled}
              onChange={(v) => update("remoteAssistanceEnabled", v)}
            />
            <Toggle
              label="Confirm before remote actions"
              hint="Ask for confirmation before dispatching any remote input."
              checked={settings.confirmRemoteActions}
              onChange={(v) => update("confirmRemoteActions", v)}
            />
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Dashboard" />
          <div className="flex flex-col">
            <Row label="Default view" hint="Landing page after sign in.">
              <select
                value={settings.defaultView}
                onChange={(e) =>
                  update("defaultView", e.target.value as typeof settings.defaultView)
                }
                className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground"
              >
                <option value="dashboard">Dashboard</option>
                <option value="workstations">Workstations</option>
                <option value="monitoring">Live monitoring</option>
              </select>
            </Row>
            <Row label="Refresh interval" hint="Data refresh cadence.">
              <select
                value={settings.refreshIntervalMs}
                onChange={(e) => update("refreshIntervalMs", Number(e.target.value))}
                className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground"
              >
                <option value={1000}>1 s</option>
                <option value={2000}>2 s</option>
                <option value={5000}>5 s</option>
              </select>
            </Row>
            <Row label="Grid density" hint="Monitoring grid card spacing.">
              <select
                value={settings.gridDensity}
                onChange={(e) =>
                  update("gridDensity", e.target.value as typeof settings.gridDensity)
                }
                className="border border-outline-strong bg-surface-lowest px-2 py-1.5 label-code text-foreground"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </Row>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Notifications" />
          <div className="flex flex-col">
            <Toggle
              label="Error alerts"
              hint="Notify when a new Python error is detected."
              checked={settings.errorAlerts}
              onChange={(v) => update("errorAlerts", v)}
            />
            <Toggle
              label="Offline workstation alerts"
              hint="Notify when a workstation stops sending heartbeats."
              checked={settings.offlineAlerts}
              onChange={(v) => update("offlineAlerts", v)}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-2">
          <PanelHeader title="System" />
          <div className="flex flex-col">
            <Row label="Server connection" hint="Backend data source in use.">
              <StatusBadge
                tone={USE_MOCK_DATA ? "warning" : "online"}
                label={USE_MOCK_DATA ? "Mock data (no backend)" : "Connected"}
              />
            </Row>
            <Row label="API base URL" hint="Configured via VITE_API_BASE_URL.">
              <span className="font-mono text-[12px] text-muted-foreground">
                {API_BASE_URL || "not configured"}
              </span>
            </Row>
            <Row label="Application version" hint="Frontend build.">
              <span className="font-mono text-[12px] text-muted-foreground">
                v1.0.0
              </span>
            </Row>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline/60 px-4 py-3 last:border-0">
      <div>
        <p className="label-code font-bold text-foreground">{label}</p>
        <p className="mt-0.5 text-[12px] text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Row label={label} hint={hint}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`flex h-6 w-11 items-center border p-0.5 transition-colors ${
          checked ? "border-primary bg-primary/20" : "border-outline-strong bg-surface-lowest"
        }`}
      >
        <span
          className={`h-4 w-4 transition-transform ${
            checked ? "translate-x-5 bg-primary" : "bg-offline"
          }`}
        />
      </button>
    </Row>
  );
}
