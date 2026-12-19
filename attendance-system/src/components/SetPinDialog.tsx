import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  getApiErrorMessage,
  getApiErrorStatus,
  notifyAdminUnauthorized,
  setEmployeePin,
  type AdminEmployee,
} from "@/services/api";

const pinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "PIN must be exactly 6 digits."),
});

type PinValues = z.infer<typeof pinSchema>;

interface SetPinDialogProps {
  employee: AdminEmployee | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function SetPinDialog({
  employee,
  open,
  onOpenChange,
  onSuccess,
}: SetPinDialogProps) {
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PinValues>({
    resolver: zodResolver(pinSchema),
    defaultValues: { pin: "" },
    mode: "onSubmit",
  });

  const closeDialog = () => {
    if (submittingRef.current) return;
    setServerError("");
    reset({ pin: "" });
    onOpenChange(false);
  };

  const onValid = async (values: PinValues) => {
    if (!employee || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setServerError("");
    try {
      const response = await setEmployeePin({
        employee_id: employee.id,
        pin: values.pin,
      });
      if (!response.success) {
        setServerError(
          response.message || "Failed to update PIN. Please try again.",
        );
        return;
      }
      reset({ pin: "" });
      onOpenChange(false);
      onSuccess();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setServerError(
        getApiErrorMessage(error, "Failed to update PIN. Please try again."),
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // React Hook Form reads its internal form ref when this submit callback runs.
  // eslint-disable-next-line react-hooks/refs
  const submitHandler = handleSubmit(onValid);
  const title = employee?.has_pin ? "Reset Employee PIN" : "Set Employee PIN";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeDialog();
        } else {
          reset({ pin: "" });
          setServerError("");
          onOpenChange(true);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {employee
              ? `Enter a new 6-digit Attendance PIN for ${employee.employee_name}.`
              : "Enter a new 6-digit Attendance PIN."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            void submitHandler(event);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <label
              htmlFor="set-employee-pin"
              className="text-sm font-medium text-slate-900"
            >
              New Attendance PIN *
            </label>
            <Input
              id="set-employee-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="new-password"
              placeholder="6-digit PIN"
              disabled={submitting}
              aria-invalid={errors.pin ? true : undefined}
              aria-describedby="set-employee-pin-help"
              {...register("pin")}
            />
            <p id="set-employee-pin-help" className="text-xs text-slate-500">
              Must be exactly 6 digits.
            </p>
            {errors.pin?.message && (
              <p role="alert" className="text-xs text-red-600">
                {errors.pin.message}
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

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeDialog}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || !employee}
              aria-busy={submitting}
              className="bg-orange-500 hover:bg-orange-600"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Saving...
                </>
              ) : (
                "Save PIN"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
