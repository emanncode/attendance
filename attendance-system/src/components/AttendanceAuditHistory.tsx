import { useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  getApiErrorMessage,
  getApiErrorStatus,
  getAttendanceAuditHistory,
  notifyAdminUnauthorized,
  type AttendanceAuditEntry,
} from "@/services/api";

function snapshot(value: AttendanceAuditEntry["before_values"]) {
  if (!value) return null;
  return [
    ["Date", value.date],
    ["Check-in", value.check_in_time],
    ["Check-out", value.check_out_time ?? "Not recorded"],
  ] as const;
}

function Snapshot({
  title,
  value,
}: {
  title: string;
  value: AttendanceAuditEntry["before_values"];
}) {
  if (!value) {
    return (
      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">{title}</h3>
        <p className="text-sm text-slate-500">No snapshot recorded.</p>
      </section>
    );
  }

  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-slate-800">{title}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {snapshot(value)?.map(([label, content]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="break-all text-slate-800">{content}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface AttendanceAuditHistoryProps {
  attendanceId: number | string;
  employeeName: string;
}

export default function AttendanceAuditHistory({
  attendanceId,
  employeeName,
}: AttendanceAuditHistoryProps) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<AttendanceAuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let current = true;
    getAttendanceAuditHistory(attendanceId)
      .then((response) => {
        if (!current) return;
        if (response.success) {
          setEntries(response.data ?? []);
        } else {
          setEntries([]);
          setError(response.message || "Could not load attendance history. Please try again.");
        }
      })
      .catch((requestError: unknown) => {
        if (!current) return;
        if (getApiErrorStatus(requestError) === 401) {
          notifyAdminUnauthorized();
        }
        setError(
          getApiErrorMessage(
            requestError,
            "Could not load attendance history. Please try again.",
          ),
        );
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [attendanceId, open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setLoading(true);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`View change history for ${employeeName}`}
          title="View change history"
        >
          <History className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[min(85vh,48rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Attendance Change History</DialogTitle>
          <DialogDescription>
            Read-only record of administrator changes for {employeeName}.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading history…
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}
        {!loading && !error && entries.length === 0 && (
          <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
            No administrator changes have been recorded for this attendance record.
          </p>
        )}
        {!loading && !error && entries.length > 0 && (
          <ol aria-label="Attendance changes" className="space-y-5">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold capitalize text-slate-900">
                      {entry.operation}
                    </h3>
                    <p className="text-sm text-slate-600">
                      By {entry.admin_username} · Admin #{entry.admin_id}
                    </p>
                  </div>
                  <time
                    dateTime={entry.changed_at.replace(" ", "T")}
                    className="text-sm text-slate-500"
                  >
                    {entry.changed_at}
                  </time>
                </div>
                {entry.reason && (
                  <p className="mb-4 text-sm text-slate-700">
                    <span className="font-medium">Correction reason:</span>{" "}
                    {entry.reason}
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Snapshot title="Previous values" value={entry.before_values} />
                  <Snapshot title="Updated values" value={entry.after_values} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
