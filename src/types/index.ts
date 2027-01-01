/** Domain types for LabMonitor. Mirrors the future Spring Boot API contract. */

export type ConnectionStatus = "ONLINE" | "OFFLINE";
export type ErrorState = "HEALTHY" | "ERROR" | "WARNING" | "DISCONNECTED";
export type Severity = "CRITICAL" | "HIGH" | "MEDIUM";
export type ScreenState = "ACTIVE" | "STALE" | "UNAVAILABLE";

export type PythonErrorType =
  | "SyntaxError"
  | "NameError"
  | "TypeError"
  | "IndexError"
  | "ZeroDivisionError"
  | "ImportError";

export interface Traceback {
  capturedAt: string;
  interpreter: string;
  lines: string[];
}

export interface AISuggestion {
  possibleCause: string;
  areaToCheck: string;
  explanation: string;
  instructorGuidance: string;
  model: string;
}

export interface ErrorAlert {
  id: string;
  workstationId: string;
  errorType: PythonErrorType;
  message: string;
  file: string;
  line: number;
  codeExcerpt: string;
  severity: Severity;
  detectedAt: string;
  ageLabel: string;
  resolved: boolean;
  traceback: Traceback;
  aiSuggestion?: AISuggestion | undefined;
}

export interface Workstation {
  id: string;
  host: string;
  bay: string;
  status: ConnectionStatus;
  errorState: ErrorState;
  errorType?: PythonErrorType | undefined;
  errorMessage?: string | undefined;
  lastHeartbeat: string;
  lastHeartbeatLabel: string;
  lastScreenUpdateLabel: string;
  screenState: ScreenState;
  screenUrl?: string | undefined;
  monitoringEnabled: boolean;
  remoteAssistanceEnabled: boolean;
  activeErrorId?: string | undefined;
  cpuUsage?: number | undefined;
  ramUsage?: number | undefined;
  diskUsage?: number | undefined;
  osInfo?: string | undefined;
  ipAddress?: string | undefined;
  hostname?: string | undefined;
  deviceId?: string | undefined;
}


export interface DashboardStats {
  total: number;
  online: number;
  activeErrors: number;
  offline: number;
  healthy: number;
  bay: string;
  session: string;
}

export type ActivityEvent =
  | "WORKSTATION_CONNECTED"
  | "WORKSTATION_DISCONNECTED"
  | "ERROR_DETECTED"
  | "ERROR_CLEARED"
  | "WORKSTATION_OPENED"
  | "SCREEN_VIEWED"
  | "REMOTE_CLICK_SENT"
  | "TEXT_COMMAND_SENT"
  | "KEY_COMMAND_SENT"
  | "AI_SUGGESTION_GENERATED";

export interface ActivityLog {
  id: string;
  time: string;
  workstationId: string;
  event: ActivityEvent;
  status: "OK" | "FAULT" | "INFO";
  description: string;
}

/** Only these four remote actions are supported by the student agent. */
export type RemoteCommandType = "click" | "type" | "key" | "hotkey";

export interface RemoteCommand {
  workstationId: string;
  type: RemoteCommandType;
  payload?: string | undefined;
}

export interface RemoteCommandResult {
  accepted: boolean;
  queuedAt: string;
  message: string;
}

export interface InstructorUser {
  id: string;
  name: string;
  role: string;
  email: string;
}

export interface AppSettings {
  monitoringEnabled: boolean;
  screenUpdateIntervalMs: number;
  autoRefresh: boolean;
  remoteAssistanceEnabled: boolean;
  confirmRemoteActions: boolean;
  defaultView: "dashboard" | "workstations" | "monitoring";
  refreshIntervalMs: number;
  gridDensity: "compact" | "comfortable";
  errorAlerts: boolean;
  offlineAlerts: boolean;
}
