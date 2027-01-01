import { mockWorkstations, LAB_BAY, LAB_SESSION, mockErrors } from "@/data/mockData";
import type { DashboardStats, Workstation } from "@/types";
import { USE_MOCK_DATA, apiRequest, delay } from "./api";

/** GET /api/students */
export async function getWorkstations(): Promise<Workstation[]> {
  if (USE_MOCK_DATA) return delay(mockWorkstations);
  return apiRequest<Workstation[]>("/api/students");
}

/** GET /api/students/{id} */
export async function getWorkstation(id: string): Promise<Workstation | null> {
  if (USE_MOCK_DATA) {
    return delay(mockWorkstations.find((w) => w.id === id) ?? null);
  }
  return apiRequest<Workstation>(`/api/students/${id}`);
}

/** GET /api/students/{id}/screen — returns latest screenshot metadata. */
export async function getWorkstationScreen(
  id: string,
): Promise<{ imageUrl?: string; capturedAt: string; available: boolean }> {
  if (USE_MOCK_DATA) {
    const ws = mockWorkstations.find((w) => w.id === id);
    return delay({
      capturedAt: ws?.lastHeartbeat ?? "--:--:--",
      available: ws?.screenState !== "UNAVAILABLE",
    });
  }
  return apiRequest(`/api/students/${id}/screen`);
}

/** GET /api/status */
export async function getDashboardStats(): Promise<DashboardStats> {
  if (USE_MOCK_DATA) {
    const online = mockWorkstations.filter((w) => w.status === "ONLINE").length;
    const activeErrors = mockErrors.filter((e) => !e.resolved).length;
    return delay({
      total: mockWorkstations.length,
      online,
      activeErrors,
      offline: mockWorkstations.length - online,
      healthy: mockWorkstations.filter((w) => w.errorState === "HEALTHY").length,
      bay: LAB_BAY,
      session: LAB_SESSION,
    });
  }
  return apiRequest<DashboardStats>("/api/status");
}
