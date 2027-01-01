import { mockActivity } from "@/data/mockData";
import type { ActivityLog } from "@/types";
import { USE_MOCK_DATA, apiRequest, delay } from "./api";

/** GET /api/activity */
export async function getActivityLogs(): Promise<ActivityLog[]> {
  if (USE_MOCK_DATA) return delay(mockActivity);
  return apiRequest<ActivityLog[]>("/api/activity");
}
