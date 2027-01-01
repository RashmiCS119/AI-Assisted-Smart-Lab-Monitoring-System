import { API_BASE_URL } from "@/services/api";
import type { Workstation } from "@/types";

/**
 * Resolves the real live desktop screenshot URL for a student workstation.
 */
export function resolveScreenUrl(ws: Workstation): string | undefined {
  if (ws.screenState === "UNAVAILABLE" || ws.status === "OFFLINE") {
    return undefined;
  }
  let url = ws.screenUrl || `/api/students/${ws.id}/screen/image`;
  if (!url.startsWith("http")) {
    url = `${API_BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
  }
  return url;
}
