import { apiRequest } from "./api";

export interface FileDTO {
  workstationId: string;
  filePath: string;
  resolvedPath?: string | null;
  content: string | null;
  success: boolean;
  message?: string;
  bytesWritten?: number | null;
  verificationResult?: string | null;
  sha256?: string | null;
  lastModified?: number | null;
  lineCount?: number | null;
}

export interface StudentFileEntry {
  path: string;
  resolvedPath: string;
  lastModified: number;
  size: number;
  source: "workspace" | "executed";
}

export interface StudentFileListResponse {
  success: boolean;
  workspaceRoot?: string;
  message?: string;
  files: StudentFileEntry[];
}

export async function readStudentFile(
  workstationId: string,
  filePath: string,
): Promise<FileDTO> {
  const query = new URLSearchParams({
    workstationId,
    filePath,
    _t: String(Date.now()),
  }).toString();
  return apiRequest<FileDTO>(`/api/files/read?${query}`, {
    method: "GET",
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

export async function writeStudentFile(
  workstationId: string,
  filePath: string,
  content: string,
): Promise<FileDTO> {
  return apiRequest<FileDTO>("/api/files/write", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
    body: JSON.stringify({ workstationId, filePath, content }),
  });
}

export async function listStudentFiles(
  workstationId: string,
): Promise<StudentFileListResponse> {
  const query = new URLSearchParams({
    workstationId,
    _t: String(Date.now()),
  }).toString();
  return apiRequest<StudentFileListResponse>(`/api/files/list?${query}`, {
    method: "GET",
    cache: "no-store",
  });
}
