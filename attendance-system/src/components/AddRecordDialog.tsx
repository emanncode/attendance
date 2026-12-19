import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Plus } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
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
  createRecord,
  getApiErrorMessage,
  getApiErrorStatus,
  notifyAdminUnauthorized,
  type AdminEmployee,
  type CreateRecordPayload,
} from "@/services/api";
import {
  compareServerDateTimes,
  fromDatetimeLocalValue,
  getLagosDate,
  parseServerDateTime,
} from "@/lib/datetime";

const addRecordSchema = z
  .object({
    employee_id: z.string().regex(/^\d+$/, "Select an employee."),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid attendance date."),
    check_in_time: z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Enter a check-in time."),
    check_out_time: z.string(),
  })
  .superRefine((values, ctx) => {
    const dateCheck = parseServerDateTime(`${values.date}T00:00`);
    if (!dateCheck) {
      ctx.addIssue({
        code: "custom",
        path: ["date"],
        message: "Select a valid attendance date.",
      });
      return;
    }
    const checkInServer = `${values.date} ${values.check_in_time}:00`;
    const parsedCheckIn = parseServerDateTime(checkInServer);
    if (!parsedCheckIn) {
      ctx.addIssue({
        code: "custom",
        path: ["check_in_time"],
        message: "Enter a valid check-in time.",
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
      const difference = compareServerDateTimes(
        checkOutServer,
        checkInServer,
      );
      if (difference === null || difference <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["check_out_time"],
          message: "Check-out must be after check-in.",
        });
      }
    }
  });

type AddRecordValues = z.infer<typeof addRecordSchema>;

interface AddRecordDialogProps {
  employees: AdminEmployee[];
  employeesLoading?: boolean;
  onSuccess: () => void;
}

export default function AddRecordDialog({
  employees,
  employeesLoading = false,
  onSuccess,
}: AddRecordDialogProps) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<AddRecordValues>({
    resolver: zodResolver(addRecordSchema),
    defaultValues: {
      employee_id: "",
      date: getLagosDate(),
      check_in_time: "",
      check_out_time: "",
    },
    mode: "onSubmit",
  });

  const selectedEmployeeId = useWatch({ control, name: "employee_id" });
  const selectedEmployee = employees.find(
    (employee) => String(employee.id) === selectedEmployeeId,
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && submittingRef.current) return;
    setOpen(nextOpen);
    if (nextOpen) {
      reset({
        employee_id: "",
        date: getLagosDate(),
        check_in_time: "",
        check_out_time: "",
      });
      setServerError("");
    }
  };

  const onValid = async (values: AddRecordValues) => {
    if (submittingRef.current) return;

    const checkInServer = `${values.date} ${values.check_in_time}:00`;
    const parsedCheckIn = parseServerDateTime(checkInServer);
    if (!parsedCheckIn) {
      setServerError("Enter a valid date and check-in time.");
      return;
    }

    let checkOutServer: string | undefined;
    if (values.check_out_time.trim() !== "") {
      const converted = fromDatetimeLocalValue(values.check_out_time);
      if (!converted) {
        setServerError("Enter a valid check-out date and time.");
        return;
      }
      const difference = compareServerDateTimes(converted, checkInServer);
      if (difference === null || difference <= 0) {
        setServerError("Check-out must be after check-in.");
        return;
      }
      checkOutServer = converted;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setServerError("");

    const payload: CreateRecordPayload = {
      employee_id: Number(values.employee_id),
      date: values.date,
      check_in_time: checkInServer,
    };
    if (checkOutServer) {
      payload.check_out_time = checkOutServer;
    }

    try {
      const response = await createRecord(payload);
      if (!response.success) {
        setServerError(
          response.message || "Failed to create attendance record.",
        );
        return;
      }
      reset({
        employee_id: "",
        date: getLagosDate(),
        check_in_time: "",
        check_out_time: "",
      });
      setOpen(false);
      onSuccess();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setServerError(
        getApiErrorMessage(
          error,
          "Failed to create attendance record. Please try again.",
        ),
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // React Hook Form reads its internal form ref when this submit callback runs.
  // eslint-disable-next-line react-hooks/refs
  const submitHandler = handleSubmit(onValid);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button className="h-11 px-5">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Add New Record
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Attendance Record</DialogTitle>
          <DialogDescription>
            Manually create an attendance record for an active employee.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void submitHandler(event);
          }}
          noValidate
        >
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label
                htmlFor="add-record-employee"
                className="text-sm font-medium"
              >
                Employee *
              </label>
              <select
                id="add-record-employee"
                className="h-11 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm transition-all outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={submitting || employeesLoading}
                aria-invalid={errors.employee_id ? true : undefined}
                aria-describedby={
                  errors.employee_id ? "add-record-employee-error" : undefined
                }
                {...register("employee_id")}
              >
                <option value="">
                  {employeesLoading
                    ? "Loading employees..."
                    : employees.length === 0
                      ? "No active employees available"
                      : "Select an employee"}
                </option>
                {employees.map((employee) => (
                  <option key={employee.id} value={String(employee.id)}>
                    {employee.employee_name} — {employee.designation}
                  </option>
                ))}
              </select>
              {errors.employee_id?.message && (
                <p
                  id="add-record-employee-error"
                  role="alert"
                  className="text-xs text-red-600"
                >
                  {errors.employee_id.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="add-record-designation"
                className="text-sm font-medium"
              >
                Designation
              </label>
              <Input
                id="add-record-designation"
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                className="bg-slate-50"
                placeholder="Select an employee to see designation"
                value={selectedEmployee?.designation ?? ""}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="add-record-date" className="text-sm font-medium">
                Date *
              </label>
              <Input
                id="add-record-date"
                type="date"
                disabled={submitting}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={
                  errors.date ? "add-record-date-error" : undefined
                }
                {...register("date")}
              />
              {errors.date?.message && (
                <p
                  id="add-record-date-error"
                  role="alert"
                  className="text-xs text-red-600"
                >
                  {errors.date.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="add-record-check-in"
                className="text-sm font-medium"
              >
                Check-In Time *
              </label>
              <Input
                id="add-record-check-in"
                type="time"
                disabled={submitting}
                aria-invalid={errors.check_in_time ? true : undefined}
                aria-describedby={
                  errors.check_in_time
                    ? "add-record-check-in-error"
                    : undefined
                }
                {...register("check_in_time")}
              />
              {errors.check_in_time?.message && (
                <p
                  id="add-record-check-in-error"
                  role="alert"
                  className="text-xs text-red-600"
                >
                  {errors.check_in_time.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="add-record-check-out"
                className="text-sm font-medium"
              >
                Check-Out Date &amp; Time (Optional)
              </label>
              <Input
                id="add-record-check-out"
                type="datetime-local"
                step={1}
                disabled={submitting}
                aria-invalid={errors.check_out_time ? true : undefined}
                aria-describedby={
                  errors.check_out_time
                    ? "add-record-check-out-error"
                    : "add-record-check-out-help"
                }
                {...register("check_out_time")}
              />
              <p
                id="add-record-check-out-help"
                className="text-xs text-slate-500"
              >
                Optional. Check-out may be on the next day for overnight
                shifts.
              </p>
              {errors.check_out_time?.message && (
                <p
                  id="add-record-check-out-error"
                  role="alert"
                  className="text-xs text-red-600"
                >
                  {errors.check_out_time.message}
                </p>
              )}
            </div>

            {serverError && (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {serverError}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? (
                <>
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Creating...
                </>
              ) : (
                "Create Record"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
