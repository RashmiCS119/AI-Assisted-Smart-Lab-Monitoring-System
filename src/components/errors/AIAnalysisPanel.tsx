import { CheckCircle2, Code2, Lightbulb, Sparkles } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/common/Button";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { CodeEditorModal } from "@/components/errors/CodeEditorModal";
import { sendHint } from "@/services/commandService";
import type { ErrorAlert } from "@/types";

/** AI-assisted analysis. Advisory guidance only — no automatic code fixing. */
export function AIAnalysisPanel({
  error,
  onResolved,
}: {
  error: ErrorAlert;
  onResolved?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [didSaveEdit, setDidSaveEdit] = useState(false);
  const ai = error.aiSuggestion;

  if (!ai) {
    return (
      <Panel>
        <PanelHeader title="AI-assisted error analysis" accent="secondary" />
        <p className="p-4 text-[12px] text-muted-foreground">
          No analysis is available for this error yet.
        </p>
      </Panel>
    );
  }

  const handleSendHint = async () => {
    setSending(true);
    try {
      await sendHint(error.workstationId, ai.instructorGuidance);
      toast.success(`Hint queued for ${error.workstationId}`);
    } catch {
      toast.error("Unable to connect to LabMonitor server");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Panel>
        <PanelHeader
          title="AI-assisted error analysis"
          subtitle="Advisory guidance generated from the captured traceback."
          accent="secondary"
          icon={<Sparkles className="text-secondary" size={14} />}
        />
        <div className="flex flex-col gap-3 p-4">
          <Section label="Possible cause" text={ai.possibleCause} tone="danger" />
          <Section label="Suggested area to check" text={ai.areaToCheck} />
          {expanded ? (
            <Section label="Conceptual explanation" text={ai.explanation} />
          ) : null}
          <Section
            label="Suggested instructor guidance"
            text={ai.instructorGuidance}
            tone="primary"
          />

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsEditOpen(true)}
            >
              <Code2 size={13} /> EDIT CODE
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
            >
              <Lightbulb size={12} /> {expanded ? "Hide suggestion" : "View suggestion"}
            </Button>
            <Button
              variant="link"
              size="sm"
              disabled={sending}
              onClick={() => void handleSendHint()}
            >
              {sending ? "Sending…" : "Send hint to student"}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onResolved?.(error.id)}
            >
              <CheckCircle2 size={12} /> Mark resolved
            </Button>
          </div>

          <p className="label-code text-muted-foreground">
            Source: {ai.model} · Guidance only — no automatic code modification.
          </p>
        </div>
      </Panel>

      <CodeEditorModal
        isOpen={isEditOpen}
        workstationId={error.workstationId}
        filePath={error.file}
        lineNum={error.line}
        onClose={() => {
          setIsEditOpen(false);
          if (didSaveEdit) {
            setDidSaveEdit(false);
            void queryClient.invalidateQueries({ queryKey: ["errors"] });
            void queryClient.invalidateQueries({ queryKey: ["workstations"] });
            void queryClient.invalidateQueries({ queryKey: ["stats"] });
            void queryClient.invalidateQueries({ queryKey: ["activity"] });
          }
        }}
        onSuccess={() => {
          // Defer query invalidation until modal closes so teacher can view verified save status
          setDidSaveEdit(true);
        }}
      />
    </>
  );
}

function Section({
  label,
  text,
  tone = "muted",
}: {
  label: string;
  text: string;
  tone?: "muted" | "danger" | "primary";
}) {
  const toneClass =
    tone === "danger"
      ? "text-danger"
      : tone === "primary"
        ? "text-primary"
        : "text-muted-foreground";
  return (
    <div className="panel-inset p-3">
      <p className={`label-code font-bold ${toneClass}`}>{label}</p>
      <p className="mt-1 text-[12px] leading-relaxed text-foreground">{text}</p>
    </div>
  );
}
