import { Outlet, createFileRoute, useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { useAuth } from "@/hooks/useAuth";
import { useErrorAlerts, useWorkstations } from "@/hooks/useLabData";

export const Route = createFileRoute("/_shell")({
  component: AppShell,
});

function AppShell() {
  const { isAuthenticated, ready } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: workstations } = useWorkstations();
  const { data: errors } = useErrorAlerts();
  const activeErrorCount = (errors ?? []).filter((e) => !e.resolved).length;

  useEffect(() => {
    if (ready && !isAuthenticated) {
      void navigate({ to: "/login", replace: true });
    }
  }, [ready, isAuthenticated, navigate]);

  if (!ready || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-lowest">
        <p className="label-code text-muted-foreground">
          Verifying instructor session…
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface-lowest">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <Sidebar activeErrorCount={activeErrorCount} />
        </div>
      </aside>

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-surface-lowest/80"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-64">
            <Sidebar
              activeErrorCount={activeErrorCount}
              onNavigate={() => setMobileNavOpen(false)}
            />
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-2 top-2 p-1 text-muted-foreground"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          totalWorkstations={workstations?.length ?? 24}
          activeErrorCount={activeErrorCount}
          onOpenMenu={() => setMobileNavOpen(true)}
        />
        <main className="flex-1 p-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
