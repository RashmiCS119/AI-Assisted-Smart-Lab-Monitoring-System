import { useQuery } from "@tanstack/react-query";
import { getActivityLogs } from "@/services/activityService";
import { getErrorAlerts } from "@/services/errorService";
import {
  getDashboardStats,
  getWorkstation,
  getWorkstations,
} from "@/services/workstationService";

/**
 * Centralized data access. Every page reads through these hooks so polling and
 * caching stay in one place instead of one timer per workstation card.
 */

export function useWorkstations() {
  return useQuery({ queryKey: ["workstations"], queryFn: getWorkstations });
}

export function useWorkstation(id: string) {
  return useQuery({
    queryKey: ["workstation", id],
    queryFn: () => getWorkstation(id),
  });
}

export function useErrorAlerts() {
  return useQuery({ queryKey: ["errors"], queryFn: getErrorAlerts });
}

export function useDashboardStats() {
  return useQuery({ queryKey: ["stats"], queryFn: getDashboardStats });
}

export function useActivityLogs() {
  return useQuery({ queryKey: ["activity"], queryFn: getActivityLogs });
}
