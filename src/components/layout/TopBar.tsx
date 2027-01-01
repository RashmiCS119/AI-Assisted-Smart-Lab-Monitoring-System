import { Bell, GraduationCap, Menu, MonitorPlay, Timer } from "lucide-react";
import { StatusDot } from "@/components/common/StatusBadge";
import { LAB_BAY, LAB_SESSION } from "@/data/mockData";

export function TopBar({
  totalWorkstations,
  activeErrorCount,
  onOpenMenu,
}: {
  totalWorkstations: number;
  activeErrorCount: number;
  onOpenMenu: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface-low px-4 py-2.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onOpenMenu}
          className="p-1 text-muted-foreground hover:text-foreground lg:hidden"
        >
          <Menu size={18} />
        </button>
        <GraduationCap className="text-primary" size={16} />
        <span className="font-mono text-[13px] font-bold text-foreground">
          {LAB_SESSION}
        </span>
        <span className="label-code text-muted-foreground">· {LAB_BAY}</span>
        <span className="hidden bg-surface-high px-2 py-1 label-code text-muted-foreground sm:inline">
          {totalWorkstations} Workstations configured
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 bg-surface-high px-2 py-1 label-code text-foreground">
          <StatusDot tone="online" /> Server Online
        </span>
        <span className="hidden items-center gap-1.5 bg-surface-high px-2 py-1 label-code text-secondary md:flex">
          <MonitorPlay size={12} /> Screenshot updates active (~5 FPS)
        </span>
        <span className="hidden items-center gap-1.5 bg-surface-high px-2 py-1 label-code tabular text-muted-foreground md:flex">
          <Timer size={12} /> Heartbeat: 2s
        </span>
        <span className="relative p-1 text-muted-foreground">
          <Bell size={16} />
          {activeErrorCount > 0 ? (
            <span className="absolute -right-1 -top-1 bg-danger-strong px-1 label-code font-bold text-danger-foreground">
              {activeErrorCount}
            </span>
          ) : null}
        </span>
      </div>
    </header>
  );
}
