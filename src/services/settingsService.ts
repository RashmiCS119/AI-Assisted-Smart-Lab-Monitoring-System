import type { AppSettings } from "@/types";

/** Local-state settings today; persisted through the backend later. */

const STORAGE_KEY = "labmonitor.settings";

export const defaultSettings: AppSettings = {
  monitoringEnabled: true,
  screenUpdateIntervalMs: 200,
  autoRefresh: true,
  remoteAssistanceEnabled: true,
  confirmRemoteActions: true,
  defaultView: "dashboard",
  refreshIntervalMs: 2000,
  gridDensity: "comfortable",
  errorAlerts: true,
  offlineAlerts: true,
};

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return defaultSettings;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return defaultSettings;
  try {
    return { ...defaultSettings, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
