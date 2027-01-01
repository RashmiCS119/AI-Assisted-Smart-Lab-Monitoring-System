import { Info, MousePointerClick, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/common/Button";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { sendRemoteCommand } from "@/services/commandService";
import type { RemoteCommandType } from "@/types";

const QUICK_KEYS = ["Enter", "Backspace", "Tab", "Escape"] as const;

const SHORTCUTS = [
  { combo: "Ctrl + S", hint: "Save file" },
  { combo: "Ctrl + C", hint: "Interrupt process" },
  { combo: "Ctrl + Z", hint: "Undo edit" },
] as const;

/**
 * The student agent supports exactly four actions: click, type, key, hotkey.
 * No destructive or power-management controls exist by design.
 */
export function RemoteAssistancePanel({
  workstationId,
  enabled,
  confirmBeforeSend = false,
}: {
  workstationId: string;
  enabled: boolean;
  confirmBeforeSend?: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<RemoteCommandType | null>(null);

  const dispatch = async (type: RemoteCommandType, payload?: string) => {
    if (!enabled) return;
    if (
      confirmBeforeSend &&
      !window.confirm(`Send remote "${type}" action to ${workstationId}?`)
    ) {
      return;
    }
    setBusy(type);
    try {
      const result = await sendRemoteCommand({ workstationId, type, payload });
      toast.success(result.message);
      if (type === "type") setText("");
    } catch {
      toast.error("Unable to connect to LabMonitor server");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="Remote assistance"
        subtitle="Direct input proxy for laboratory instruction."
        accent="secondary"
        actions={
          <StatusBadge
            tone={enabled ? "info" : "offline"}
            label={enabled ? "Remote input enabled" : "Remote input unavailable"}
          />
        }
      />

      <div className="flex flex-col gap-3 p-4">
        <div className="flex gap-2 panel-inset p-3">
          <Info className="mt-0.5 shrink-0 text-secondary" size={14} />
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Remote actions are initiated by the instructor and sent to the
            selected workstation ({workstationId}). Educational assistance only.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="panel-inset flex flex-col gap-3 p-3">
            <p className="label-code font-bold text-foreground">Mouse</p>
            <p className="text-[12px] text-muted-foreground">
              Focus the cursor at the current caret position on the student
              monitor.
            </p>
            <Button
              variant="secondary"
              size="sm"
              disabled={!enabled || busy === "click"}
              onClick={() => void dispatch("click")}
            >
              <MousePointerClick size={12} />
              {busy === "click" ? "Sending…" : "Send click at cursor"}
            </Button>
          </div>

          <div className="panel-inset flex flex-col gap-3 p-3">
            <p className="label-code font-bold text-foreground">Keyboard keys</p>
            <p className="text-[12px] text-muted-foreground">
              Inject a single navigational key into the student editor.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_KEYS.map((key) => (
                <Button
                  key={key}
                  variant="secondary"
                  size="sm"
                  disabled={!enabled || busy === "key"}
                  onClick={() => void dispatch("key", key)}
                >
                  {key}
                </Button>
              ))}
            </div>
          </div>

          <div className="panel-inset flex flex-col gap-3 p-3">
            <p className="label-code font-bold text-foreground">Shortcuts</p>
            <p className="text-[12px] text-muted-foreground">
              Send standard editor control combinations.
            </p>
            <div className="flex flex-col gap-2">
              {SHORTCUTS.map(({ combo, hint }) => (
                <Button
                  key={combo}
                  variant="secondary"
                  size="sm"
                  className="justify-between"
                  disabled={!enabled || busy === "hotkey"}
                  onClick={() => void dispatch("hotkey", combo)}
                >
                  <span>{combo}</span>
                  <span className="text-muted-foreground">{hint}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="panel-inset p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label-code font-bold text-foreground">
              Send text / code snippet to student
            </p>
            <p className="label-code text-muted-foreground">
              Types text into the active focus on {workstationId}
            </p>
          </div>
          <form
            className="mt-2 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void dispatch("type", text.trim());
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!enabled}
              placeholder="e.g. if node.left is None:"
              aria-label="Text to send to workstation"
              className="w-full border border-outline-strong bg-surface-lowest px-3 py-2 font-mono text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-secondary disabled:opacity-50"
            />
            <Button
              type="submit"
              variant="link"
              disabled={!enabled || !text.trim() || busy === "type"}
              className="shrink-0"
            >
              <Send size={12} />
              {busy === "type" ? "Sending…" : `Send text to ${workstationId}`}
            </Button>
          </form>
        </div>
      </div>
    </Panel>
  );
}
