import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import AttendanceAuditHistory from "./AttendanceAuditHistory";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  deleteRecord,
  getApiErrorMessage,
  getApiErrorStatus,
  notifyAdminUnauthorized,
  updateRecord,
  type AttendanceRecord,
  type UpdateRecordPayload,
} from "@/services/api";
import {
  compareServerDateTimes,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/lib/datetime";

const editRecordSchema = z
  .object({
    check_in_time: z.string(),
    check_out_time: z.string(),
  })
  .superRefine((values, ctx) => {
    const checkInServer = fromDatetimeLocalValue(values.check_in_time);
    if (!checkInServer) {
      ctx.addIssue({
        code: "custom",
        path: ["check_in_time"],
        message: "Enter a valid check-in date and time.",
      });
      return;
    }
    if (values.check_out_time.trim() !== "") {
      const checkOutServer = fromDatetimeLocalValue(values.check_out_time);
      if (!checkOutServer) {
        ctx.addIssue({
          code: "custom",
          path: ["check_out_time"],
          message: "Enter a valid check-out date and time.",
        });
        return;
      }
      const difference = compareServerDateTimes(checkOutServer, checkInServer);
      if (difference === null || difference <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["check_out_time"],
          message: "Check-out must be after check-in.",
        });
      }
    }
  });

type EditRecordValues = z.infer<typeof editRecordSchema>;

interface RecordActionsProps {
  record: AttendanceRecord;
  onUpdate: () => void;
}

export default function RecordActions({ record, onUpdate }: RecordActionsProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<EditRecordValues>({
    resolver: zodResolver(editRecordSchema),
    defaultValues: {
      check_in_time: toDatetimeLocalValue(record.check_in_time),
      check_out_time: toDatetimeLocalValue(record.check_out_time),
    },
    mode: "onSubmit",
  });

  const checkOutValue = useWatch({ control, name: "check_out_time" });
  const fieldBaseId = `record-${String(record.id)}`;

  const handleEditOpenChange = (open: boolean) => {
    if (!open && savingRef.current) return;
    setEditOpen(open);
    if (open) {
      reset({
        check_in_time: toDatetimeLocalValue(record.check_in_time),
        check_out_time: toDatetimeLocalValue(record.check_out_time),
      });
      setEditError("");
    }
  };

  const onValidEdit = async (values: EditRecordValues) => {
    if (savingRef.current) return;
    const checkInServer = fromDatetimeLocalValue(values.check_in_time);
    if (!checkInServer) {
      setEditError("Enter a valid check-in date and time.");
      return;
    }
    let checkOutServer: string | null = null;
    if (values.check_out_time.trim() !== "") {
      checkOutServer = fromDatetimeLocalValue(values.check_out_time);
      if (!checkOutServer) {
        setEditError("Enter a valid check-out date and time.");
        return;
      }
      const difference = compareServerDateTimes(checkOutServer, checkInServer);
      if (difference === null || difference <= 0) {
        setEditError("Check-out must be after check-in.");
        return;
      }
    }

    savingRef.current = true;
    setSaving(true);
    setEditError("");

    const payload: UpdateRecordPayload = {
      check_in_time: checkInServer,
      check_out_time: checkOutServer,
    };

    try {
      const response = await updateRecord(record.id, payload);
      if (!response.success) {
        setEditError(
          response.message || "Failed to update attendance record.",
        );
        return;
      }
      setEditOpen(false);
      onUpdate();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setEditError(
        getApiErrorMessage(
          error,
          "Failed to update attendance record. Please try again.",
        ),
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // React Hook Form reads its internal form ref when this submit callback runs.
  // eslint-disable-next-line react-hooks/refs
  const submitEditHandler = handleSubmit(onValidEdit);

  const handleDelete = async () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const response = await deleteRecord(record.id);
      if (!response.success) {
        setDeleteError(
          response.message || "Failed to delete attendance record.",
        );
        return;
      }
      setDeleteOpen(false);
      onUpdate();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setDeleteError(
        getApiErrorMessage(
          error,
          "Failed to delete attendance record. Please try again.",
        ),
      );
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <div className="flex justify-end gap-2">
      <AttendanceAuditHistory
        attendanceId={record.id}
        employeeName={record.employee_name}
      />
      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={handleEditOpenChange}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Edit attendance record for ${record.employee_name}`}
            title="Edit record"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Attendance Record</DialogTitle>
            <DialogDescription>
              Update check-in and check-out times for {record.employee_name}.
              Check-out may be on the next day for overnight shifts.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              void submitEditHandler(event);
            }}
            noValidate
          >
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label
                  htmlFor={`${fieldBaseId}-check-in`}
                  className="text-sm font-medium"
                >
                  Check-In Date &amp; Time *
                </label>
                <Input
                  id={`${fieldBaseId}-check-in`}
                  type="datetime-local"
                  step={1}
                  disabled={saving}
                  aria-invalid={errors.check_in_time ? true : undefined}
                  aria-describedby={
                    errors.check_in_time
                      ? `${fieldBaseId}-check-in-error`
                      : undefined
                  }
                  {...register("check_in_time")}
                />
                {errors.check_in_time?.message && (
                  <p
                    id={`${fieldBaseId}-check-in-error`}
                    role="alert"
                    className="text-xs text-red-600"
                  >
                    {errors.check_in_time.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${fieldBaseId}-check-out`}
                    className="text-sm font-medium"
                  >
                    Check-Out Date &amp; Time
                  </label>
                  {checkOutValue && (
                    <button
                      type="button"
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline disabled:opacity-50"
                      disabled={saving}
                      onClick={() =>
                        setValue("check_out_time", "", {
                          shouldValidate: true,
                          shouldDirty: true,
                        })
                      }
                    >
                      Clear check-out
                    </button>
                  )}
                </div>
                <Input
                  id={`${fieldBaseId}-check-out`}
                  type="datetime-local"
                  step={1}
                  disabled={saving}
                  aria-invalid={errors.check_out_time ? true : undefined}
                  aria-describedby={
                    errors.check_out_time
                      ? `${fieldBaseId}-check-out-error`
                      : `${fieldBaseId}-check-out-help`
                  }
                  {...register("check_out_time")}
                />
                <p
                  id={`${fieldBaseId}-check-out-help`}
                  className="text-xs text-slate-500"
                >
                  Leave empty to clear check-out and reopen the record.
                </p>
                {errors.check_out_time?.message && (
                  <p
                    id={`${fieldBaseId}-check-out-error`}
                    role="alert"
                    className="text-xs text-red-600"
                  >
                    {errors.check_out_time.message}
                  </p>
                )}
              </div>

              {editError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {editError}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => handleEditOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving} aria-busy={saving}>
                {saving ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && deletingRef.current) return;
          setDeleteOpen(open);
          if (open) setDeleteError("");
        }}
      >
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-danger hover:text-danger"
            aria-label={`Delete attendance record for ${record.employee_name}`}
            title="Delete record"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Record</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this attendance record for{" "}
              {record.employee_name}? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {deleteError}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                void handleDelete();
              }}
              disabled={deleting}
              aria-busy={deleting}
              className="bg-danger hover:bg-danger-dark"
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
