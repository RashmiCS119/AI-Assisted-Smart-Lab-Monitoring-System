import { useCallback, useEffect, useRef, useState } from "react";
import { Code2, Save, X, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/common/Button";
import { readStudentFile, writeStudentFile } from "@/services/fileService";

interface CodeEditorModalProps {
  isOpen: boolean;
  workstationId: string;
  filePath: string;
  lineNum?: number;
  onClose: () => void;
  onSuccess?: () => void;
}

function formatTimestamp(ms: number | null): string | null {
  if (!ms) return null;
  try {
    return new Date(ms).toLocaleTimeString();
  } catch {
    return null;
  }
}

export function CodeEditorModal({
  isOpen,
  workstationId,
  filePath,
  lineNum,
  onClose,
  onSuccess,
}: CodeEditorModalProps) {
  const [content, setContent] = useState<string>("");
  const [originalContent, setOriginalContent] = useState<string>("");
  const [resolvedPath, setResolvedPath] = useState<string | null>(null);
  const [lastModified, setLastModified] = useState<number | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);

  const isDirty = content !== originalContent;

  const loadFile = useCallback(
    async (options?: { isManualRefresh?: boolean }) => {
      if (!workstationId || !filePath) return;

      const reqId = ++requestIdRef.current;
      setLoading(true);
      setErrorMsg(null);
      setSuccessMsg(null);
      setLoadFailed(false);

      // Clear stale content on fresh open so old code is never displayed
      if (!options?.isManualRefresh) {
        setContent("");
        setOriginalContent("");
        setResolvedPath(null);
        setLastModified(null);
        setSha256(null);
      }

      try {
        const res = await readStudentFile(workstationId, filePath);
        if (reqId !== requestIdRef.current) return;

        if (res.success && res.content !== null) {
          const normalized = res.content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
          setContent(normalized);
          setOriginalContent(normalized);
          setResolvedPath(res.resolvedPath ?? null);
          setLastModified(res.lastModified ?? null);
          setSha256(res.sha256 ?? null);
          setLastFetchedAt(new Date().toLocaleTimeString());
          setLoadFailed(false);
          if (options?.isManualRefresh) {
            toast.success(`Refreshed latest code from ${workstationId}`);
          }
        } else {
          setLoadFailed(true);
          if (!options?.isManualRefresh) {
            setContent("");
            setOriginalContent("");
          }
          setResolvedPath(res.resolvedPath ?? null);
          setErrorMsg(res.message || "Failed to load student source file");
        }
      } catch (err: unknown) {
        if (reqId !== requestIdRef.current) return;
        setLoadFailed(true);
        if (!options?.isManualRefresh) {
          setContent("");
          setOriginalContent("");
        }
        const msg = err instanceof Error ? err.message : "Could not connect to LabMonitor server";
        setErrorMsg(msg);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [workstationId, filePath],
  );

  // Always fetch fresh content from the student agent whenever the modal opens or target changes
  useEffect(() => {
    if (isOpen && workstationId && filePath) {
      void loadFile({ isManualRefresh: false });
    }
    return () => {
      // Invalidate in-flight requests on unmount or target switch
      requestIdRef.current += 1;
    };
  }, [isOpen, workstationId, filePath, loadFile]);

  const handleRefresh = () => {
    if (isDirty) {
      const confirmed = window.confirm(
        "You have unsaved edits. Refreshing will discard them and load the latest code from the student workstation. Continue?",
      );
      if (!confirmed) return;
    }
    void loadFile({ isManualRefresh: true });
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    // Save to the exact resolved path when known so there is zero ambiguity
    const targetPath = resolvedPath || filePath;

    try {
      const res = await writeStudentFile(workstationId, targetPath, content);
      if (res.success) {
        const verifiedPath = res.resolvedPath || targetPath;
        const verifiedLabel = res.verificationResult || "VERIFIED";
        const byteInfo =
          res.bytesWritten != null ? ` · ${res.bytesWritten} bytes` : "";
        const msg = `Saved & ${verifiedLabel} on ${workstationId}${byteInfo}`;

        setOriginalContent(content);
        setResolvedPath(verifiedPath);
        setLastModified(res.lastModified ?? Date.now());
        setSha256(res.sha256 ?? null);
        setLastFetchedAt(new Date().toLocaleTimeString());
        setSuccessMsg(msg);
        toast.success(msg);
        if (onSuccess) {
          onSuccess();
        }
      } else {
        const msg = res.message || "Failed to update file on student workstation";
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error communicating with workstation agent";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const lines = content.split("\n");
  const modifiedLabel = formatTimestamp(lastModified);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col border border-outline bg-surface-lowest shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-outline bg-surface-high/60 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Code2 size={18} className="shrink-0 text-secondary" />
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 font-mono text-sm font-bold text-foreground">
                <span>
                  Edit Student Source Code ·{" "}
                  <span className="text-primary">{workstationId}</span>
                </span>
                {isDirty && (
                  <span className="border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                    Unsaved
                  </span>
                )}
              </h3>
              <p
                className="truncate font-mono text-[11px] text-muted-foreground"
                title={resolvedPath || filePath}
              >
                {resolvedPath || filePath}{" "}
                {lineNum ? `(Error on line ${lineNum})` : ""}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || saving}
              onClick={handleRefresh}
              title="Fetch latest code directly from the student workstation"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>
            <button
              onClick={onClose}
              aria-label="Close editor"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Status Messages */}
        {errorMsg && (
          <div className="flex items-center justify-between gap-2 border-b border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger">
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle size={14} className="shrink-0" />
              <span className="break-all">{errorMsg}</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void loadFile({ isManualRefresh: false })}
            >
              Retry
            </Button>
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-400">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Sync Metadata Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/60 bg-surface-lowest/80 px-4 py-1.5 font-mono text-[10px] text-muted-foreground">
          <span>
            Live source from agent{lastFetchedAt ? ` · synced ${lastFetchedAt}` : ""}
            {modifiedLabel ? ` · file modified ${modifiedLabel}` : ""}
          </span>
          {sha256 && <span>sha256: {sha256.slice(0, 12)}</span>}
        </div>

        {/* Code Editor Body */}
        <div className="relative flex-1 overflow-hidden p-4">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
              <RefreshCw className="animate-spin" size={16} />
              <span>Fetching latest live file from {workstationId}…</span>
            </div>
          ) : loadFailed && !content ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
              <AlertCircle size={24} className="text-danger" />
              <p>Could not load the latest source code from {workstationId}.</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void loadFile({ isManualRefresh: false })}
              >
                <RefreshCw size={13} /> Try again
              </Button>
            </div>
          ) : (
            <div className="flex h-[420px] overflow-auto border border-outline bg-black/90 font-mono text-xs">
              {/* Line Numbers */}
              <div className="select-none border-r border-outline/40 bg-surface-lowest/50 px-3 py-2 text-right text-muted-foreground/60">
                {lines.map((_, i) => (
                  <div
                    key={i}
                    style={{ lineHeight: "1.5rem" }}
                    className={
                      lineNum === i + 1
                        ? "bg-danger/20 px-1 font-bold text-danger"
                        : ""
                    }
                  >
                    {i + 1}
                  </div>
                ))}
              </div>

              {/* Textarea */}
              <textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (successMsg) setSuccessMsg(null);
                }}
                spellCheck={false}
                className="w-full flex-1 resize-none bg-transparent p-2 text-foreground focus:outline-none"
                style={{ lineHeight: "1.5rem" }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline bg-surface-high/40 px-4 py-3">
          <p className="label-code text-muted-foreground">
            Saved directly to disk on {workstationId}. VS Code reloads automatically if the file has no unsaved edits.
          </p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={loading || saving || loadFailed}
              onClick={() => void handleSave()}
            >
              <Save size={14} />
              {saving ? `Saving to ${workstationId}…` : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
