import { Code2 } from "lucide-react";
import { Button } from "@/components/common/Button";
import { EmptyState } from "@/components/common/States";
import { SeverityBadge, StatusBadge } from "@/components/common/StatusBadge";
import type { ErrorAlert } from "@/types";

/** Reusable active-error table used on the dashboard. */
export function ErrorTable({
  errors,
  onEditCode,
}: {
  errors: ErrorAlert[];
  onEditCode?: (err: ErrorAlert) => void;
}) {
  if (errors.length === 0) {
    return (
      <EmptyState
        positive
        title="No active errors"
        description="All monitored workstations are executing without uncaught tracebacks."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left">
        <thead>
          <tr className="border-b border-outline">
            {["PC ID", "Error Type", "Error Message", "Time", "Status", "Action"].map(
              (h) => (
                <th
                  key={h}
                  className="px-4 py-2 label-code font-bold text-muted-foreground"
                >
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {errors.map((err) => (
            <tr
              key={err.id}
              data-error-id={err.id}
              className="cursor-pointer border-b border-outline/60 transition-colors last:border-0 hover:bg-surface-high/40"
            >
              <td className="px-4 py-3">
                <span className="bg-surface-high px-2 py-1 font-mono text-[12px] font-bold text-primary">
                  {err.workstationId}
                </span>
              </td>
              <td className="px-4 py-3">
                <StatusBadge tone="error" dot={false} label={err.errorType} />
              </td>
              <td className="px-4 py-3">
                <p className="font-mono text-[12px] text-foreground">
                  {err.message}
                </p>
                <p className="mt-0.5 label-code text-muted-foreground">
                  {err.file}:{err.line}
                </p>
              </td>
              <td className="px-4 py-3 label-code tabular text-muted-foreground">
                {err.ageLabel}
              </td>
              <td className="px-4 py-3">
                <SeverityBadge severity={err.severity} />
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-1.5">
                  {onEditCode && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditCode(err);
                      }}
                    >
                      <Code2 size={12} /> Edit Code
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
