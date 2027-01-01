import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/common/Button";
import type { Traceback } from "@/types";

export function TracebackBlock({
  traceback,
  maxHeight = "max-h-56",
}: {
  traceback: Traceback;
  maxHeight?: string;
}) {
  const text = traceback.lines.join("\n");

  return (
    <div className="panel-inset">
      <div className="flex items-center justify-between border-b border-outline px-3 py-1.5">
        <span className="label-code text-muted-foreground">
          Traceback capture · {traceback.interpreter}
        </span>
        <span className="label-code tabular text-muted-foreground">
          {traceback.capturedAt}
        </span>
      </div>
      <pre
        className={`${maxHeight} overflow-auto px-3 py-2 font-mono text-[11px] leading-[16px] text-foreground`}
      >
        {traceback.lines.map((line, i) => (
          <div
            key={i}
            className={
              i === traceback.lines.length - 1
                ? "text-danger"
                : "text-muted-foreground"
            }
          >
            {line}
          </div>
        ))}
      </pre>
      <div className="border-t border-outline p-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void navigator.clipboard?.writeText(text);
            toast.success("Traceback copied to clipboard");
          }}
        >
          <Copy size={12} /> Copy error details
        </Button>
      </div>
    </div>
  );
}
