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
  addEmployee,
  getApiErrorMessage,
  getApiErrorStatus,
  notifyAdminUnauthorized,
} from "@/services/api";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_PATTERN = /^\d{6}$/;

const addEmployeeSchema = z.object({
  employee_name: z
    .string()
    .refine(
      (value) => value.trim().length > 0,
      "Employee name is required.",
    ),
  designation: z
    .string()
    .refine((value) => value.trim().length > 0, "Designation is required."),
  email: z
    .string()
    .refine(
      (value) =>
        value.trim() === "" || EMAIL_PATTERN.test(value.trim()),
      "Enter a valid email address.",
    ),
  pin: z.string().regex(PIN_PATTERN, "PIN must be exactly 6 digits."),
});

type AddEmployeeValues = z.infer<typeof addEmployeeSchema>;

interface AddEmployeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function AddEmployeeDialog({
  open,
  onOpenChange,
  onSuccess,
}: AddEmployeeDialogProps) {
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddEmployeeValues>({
    resolver: zodResolver(addEmployeeSchema),
    defaultValues: {
      employee_name: "",
      designation: "",
      email: "",
      pin: "",
    },
    mode: "onSubmit",
  });

  const closeDialog = () => {
    if (submittingRef.current) return;
    setServerError("");
    reset();
    onOpenChange(false);
  };

  const onValid = async (values: AddEmployeeValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setServerError("");

    const email = values.email.trim();
    try {
      const response = await addEmployee({
        employee_name: values.employee_name.trim(),
        designation: values.designation.trim(),
        ...(email ? { email } : {}),
        pin: values.pin,
      });
      if (!response.success) {
        setServerError(
          response.message || "Failed to add employee. Please try again.",
        );
        return;
      }
      reset();
      onOpenChange(false);
      onSuccess();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setServerError(
        getApiErrorMessage(error, "Failed to add employee. Please try again."),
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
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeDialog();
        } else {
          reset({ employee_name: "", designation: "", email: "", pin: "" });
          setServerError("");
          onOpenChange(true);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Employee</DialogTitle>
          <DialogDescription>
            Enter employee details and set a 6-digit attendance PIN.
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
              htmlFor="add-employee-name"
              className="text-sm font-medium text-slate-900"
            >
              Employee Name *
            </label>
            <Input
              id="add-employee-name"
              placeholder="John Doe"
              disabled={submitting}
              aria-invalid={errors.employee_name ? true : undefined}
              aria-describedby={
                errors.employee_name ? "add-employee-name-error" : undefined
              }
              {...register("employee_name")}
            />
            {errors.employee_name?.message && (
              <p
                id="add-employee-name-error"
                role="alert"
                className="text-xs text-red-600"
              >
                {errors.employee_name.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="add-employee-designation"
              className="text-sm font-medium text-slate-900"
            >
              Designation *
            </label>
            <Input
              id="add-employee-designation"
              placeholder="Software Engineer"
              disabled={submitting}
              aria-invalid={errors.designation ? true : undefined}
              aria-describedby={
                errors.designation
                  ? "add-employee-designation-error"
                  : undefined
              }
              {...register("designation")}
            />
            {errors.designation?.message && (
              <p
                id="add-employee-designation-error"
                role="alert"
                className="text-xs text-red-600"
              >
                {errors.designation.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="add-employee-email"
              className="text-sm font-medium text-slate-900"
            >
              Email
            </label>
            <Input
              id="add-employee-email"
              placeholder="john@example.com"
              type="email"
              disabled={submitting}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={
                errors.email ? "add-employee-email-error" : undefined
              }
              {...register("email")}
            />
            {errors.email?.message && (
              <p
                id="add-employee-email-error"
                role="alert"
                className="text-xs text-red-600"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="add-employee-pin"
              className="text-sm font-medium text-slate-900"
            >
              Attendance PIN *
            </label>
            <Input
              id="add-employee-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="new-password"
              placeholder="6-digit PIN"
              disabled={submitting}
              aria-invalid={errors.pin ? true : undefined}
              aria-describedby="add-employee-pin-help"
              {...register("pin")}
            />
            <p id="add-employee-pin-help" className="text-xs text-slate-500">
              Required. The employee uses this 6-digit PIN to check in and out.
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
              disabled={submitting}
              aria-busy={submitting}
              className="bg-orange-500 hover:bg-orange-600"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Adding...
                </>
              ) : (
                "Add Employee"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
