import type { RemoteCommand, RemoteCommandResult } from "@/types";
import { USE_MOCK_DATA, apiRequest, delay } from "./api";

/**
 * POST /api/commands
 * The student agent supports exactly four actions: click, type, key, hotkey.
 * No destructive or system-administration commands exist.
 */
export async function sendRemoteCommand(
  command: RemoteCommand,
): Promise<RemoteCommandResult> {
  if (USE_MOCK_DATA) {
    return delay(
      {
        accepted: true,
        queuedAt: new Date().toLocaleTimeString("en-GB"),
        message: `Command "${command.type}" queued for ${command.workstationId}.`,
      },
      350,
    );
  }
  return apiRequest<RemoteCommandResult>("/api/commands", {
    method: "POST",
    body: JSON.stringify(command),
  });
}

/** Sends a pedagogical hint to the student workstation as a text command. */
export async function sendHint(
  workstationId: string,
  hint: string,
): Promise<RemoteCommandResult> {
  return sendRemoteCommand({ workstationId, type: "type", payload: hint });
}
