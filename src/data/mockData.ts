import type {
  ActivityLog,
  ErrorAlert,
  Workstation,
} from "@/types";

export const LAB_SESSION = "CS201 Data Structures Lab";
export const LAB_BAY = "Lab Bay 304";

export const mockErrors: ErrorAlert[] = [];

export const mockWorkstations: Workstation[] = Array.from(
  { length: 24 },
  (_, i) => {
    const id = `PC-${String(i + 1).padStart(2, "0")}`;
    return {
      id,
      host: `lab-${id.toLowerCase()}.internal.lan`,
      bay: "Bay 304",
      status: "OFFLINE",
      errorState: "HEALTHY",
      errorType: undefined,
      errorMessage: undefined,
      lastHeartbeat: "--:--:--",
      lastHeartbeatLabel: "Offline",
      lastScreenUpdateLabel: "No capture",
      screenState: "UNAVAILABLE",
      monitoringEnabled: true,
      remoteAssistanceEnabled: true,
      activeErrorId: undefined,
    } satisfies Workstation;
  },
);

export const mockActivity: ActivityLog[] = [];
