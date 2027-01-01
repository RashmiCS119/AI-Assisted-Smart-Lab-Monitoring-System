import { Link, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  LayoutGrid,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Settings as SettingsIcon,
} from "lucide-react";
import logo from "@/assets/labmonitor-logo.png";
import { StatusDot } from "@/components/common/StatusBadge";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { USE_MOCK_DATA } from "@/services/api";


const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { to: "/workstations", label: "Workstations", icon: MonitorSmartphone },
  { to: "/errors", label: "Error Alerts", icon: AlertTriangle },
  { to: "/monitoring", label: "Live Monitoring", icon: Monitor },
  { to: "/activity", label: "Activity Logs", icon: Activity },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

export function Sidebar({
  activeErrorCount,
  onNavigate,
}: {
  activeErrorCount: number;
  onNavigate?: () => void;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex h-full flex-col justify-between border-r border-outline bg-surface-low">
      <div className="flex flex-col gap-4 p-3">
        <div className="flex items-center gap-3 px-1 py-1">
          <img
            src={logo}
            alt="LabMonitor logo"
            width={32}
            height={32}
            className="h-8 w-8 object-contain"
          />
          <div className="min-w-0">
            <p className="truncate font-mono text-[14px] font-bold tracking-tight text-foreground">
              LabMonitor
            </p>
            <p className="truncate label-code text-muted-foreground">
              Centralized Laboratory Monitoring
            </p>
          </div>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              activeProps={{
                className: "bg-surface-high text-primary font-bold",
              }}
              inactiveProps={{
                className:
                  "text-muted-foreground hover:bg-surface-high hover:text-foreground",
              }}
              className="flex items-center justify-between px-2 py-2.5 label-code transition-colors"
            >
              <span className="flex items-center gap-3">
                <Icon size={16} />
                {label}
              </span>
              {to === "/errors" && activeErrorCount > 0 ? (
                <span className="bg-danger-strong px-1.5 label-code font-bold text-danger-foreground">
                  {activeErrorCount}
                </span>
              ) : null}
              {to === "/monitoring" ? <StatusDot tone="online" pulse /> : null}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-center justify-between bg-surface-lowest px-2 py-1.5">
          <span className="flex items-center gap-2 label-code text-foreground">
            <StatusDot tone="online" /> Server: Online
          </span>
          <span className="label-code text-muted-foreground">
            {USE_MOCK_DATA ? "Mock API" : "Live LAN API"}
          </span>
        </div>

        <div className="flex items-center justify-between bg-surface-container p-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-foreground">
              {user?.name ?? "Instructor"}
            </p>
            <p className="truncate label-code text-muted-foreground">
              {user?.role ?? "Lab Instructor"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Log out"
            onClick={() => {
              logout();
              void navigate({ to: "/login" });
            }}
            className={cn(
              "p-1.5 text-muted-foreground transition-colors hover:text-danger",
            )}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
