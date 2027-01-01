import { mockErrors } from "@/data/mockData";
import type { ErrorAlert } from "@/types";
import { USE_MOCK_DATA, apiRequest, delay } from "./api";

/** GET /api/errors */
export async function getErrorAlerts(): Promise<ErrorAlert[]> {
  if (USE_MOCK_DATA) return delay(mockErrors);
  return apiRequest<ErrorAlert[]>("/api/errors");
}

export async function getErrorForWorkstation(
  workstationId: string,
): Promise<ErrorAlert | null> {
  const all = await getErrorAlerts();
  return all.find((e) => e.workstationId === workstationId && !e.resolved) ?? null;
}

/** POST /api/errors/{id}/resolve — instructor marks an error as resolved. */
export async function markErrorResolved(id: string): Promise<ErrorAlert | null> {
  if (USE_MOCK_DATA) {
    const found = mockErrors.find((e) => e.id === id);
    if (found) found.resolved = true;
    return delay(found ?? null, 250);
  }
  return apiRequest<ErrorAlert>(`/api/errors/${id}/resolve`, { method: "POST" });
}
