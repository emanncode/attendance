import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Clock, Loader2, LogOut, MapPin } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import EmployeeSearchField from "./EmployeeSearchField";
import {
  checkIn,
  checkOut,
  getApiErrorMessage,
  type AttendanceActionPayload,
  type EmployeeSearchResult,
} from "@/services/api";
import {
  captureCurrentPosition,
  getGeolocationErrorMessage,
  isCapturedLocationStale,
  type CapturedLocation,
} from "@/lib/geolocation";

const attendanceSchema = z.object({
  pin: z
    .string()
    .regex(/^\d{6}$/, "Enter your 6-digit Attendance PIN (numbers only)."),
});

type AttendanceValues = z.infer<typeof attendanceSchema>;

interface AttendanceFormProps {
  mode: "check-in" | "check-out";
}

interface StatusMessage {
  type: "success" | "error";
  text: string;
}

export default function AttendanceForm({ mode }: AttendanceFormProps) {
  const isCheckIn = mode === "check-in";
  const actionLabel = isCheckIn ? "Check In" : "Check Out";
  const actionLabelLower = isCheckIn ? "check in" : "check out";
  const idPrefix = isCheckIn ? "checkin" : "checkout";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AttendanceValues>({
    resolver: zodResolver(attendanceSchema),
    defaultValues: { pin: "" },
    mode: "onSubmit",
  });

  const [selectedEmployee, setSelectedEmployee] =
    useState<EmployeeSearchResult | null>(null);
  const [location, setLocation] = useState<CapturedLocation | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    employee?: string;
    location?: string;
  }>({});
  const [message, setMessage] = useState<StatusMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const validateContext = (): boolean => {
    const nextErrors: { employee?: string; location?: string } = {};
    if (!selectedEmployee) {
      nextErrors.employee = "Select your name from the search results.";
    }
    if (!location) {
      nextErrors.location = `Capture your location before you ${actionLabelLower}.`;
    } else if (isCapturedLocationStale(location.captured_at)) {
      nextErrors.location =
        "Your captured location is more than 5 minutes old. Please capture your location again.";
    }
    setFieldErrors(nextErrors);
    if (nextErrors.location) {
      setLocationError(nextErrors.location);
    }
    return Object.keys(nextErrors).length === 0;
  };

  const onInvalid = () => {
    setMessage(null);
    validateContext();
  };

  const onValid = async (values: AttendanceValues) => {
    if (submittingRef.current) return;
    setMessage(null);
    if (!validateContext()) return;

    const employee = selectedEmployee;
    const captured = location;
    if (!employee || !captured) return;

    submittingRef.current = true;
    setSubmitting(true);

    const payload: AttendanceActionPayload = {
      employee_id: employee.id,
      pin: values.pin,
      latitude: captured.latitude,
      longitude: captured.longitude,
      accuracy_m: captured.accuracy_m,
      captured_at: captured.captured_at,
    };

    try {
      if (isCheckIn) {
        const response = await checkIn(payload);
        if (response.success) {
          const text =
            response.message?.trim() ||
            "Checked in successfully.";
          setMessage({ type: "success", text });
          reset({ pin: "" });
          setSelectedEmployee(null);
          setLocation(null);
          setLocationError("");
          setFieldErrors({});
        } else {
          setMessage({
            type: "error",
            text:
              response.message?.trim() ||
              "Failed to check in. Please try again.",
          });
        }
      } else {
        const response = await checkOut(payload);
        if (response.success) {
          let text = response.message?.trim() || "Checked out successfully.";
          if (response.data?.duration) {
            text += ` Duration: ${response.data.duration}`;
          }
          setMessage({ type: "success", text });
          reset({ pin: "" });
          setSelectedEmployee(null);
          setLocation(null);
          setLocationError("");
          setFieldErrors({});
        } else {
          setMessage({
            type: "error",
            text:
              response.message?.trim() ||
              "Failed to check out. Please try again.",
          });
        }
      }
    } catch (error: unknown) {
      setMessage({
        type: "error",
        text: getApiErrorMessage(
          error,
          `Failed to ${actionLabelLower}. Please try again.`,
        ),
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // React Hook Form reads its internal form ref when this submit callback runs.
  // eslint-disable-next-line react-hooks/refs
  const submitHandler = handleSubmit(onValid, onInvalid);

  const handleGetLocation = async () => {
    if (gettingLocation || submitting) return;
    setGettingLocation(true);
    setLocationError("");
    setMessage(null);
    try {
      const captured = await captureCurrentPosition();
      setLocation(captured);
      setFieldErrors((previous) => ({
        ...previous,
        location: undefined,
      }));
    } catch (error: unknown) {
      setLocationError(
        error instanceof Error
          ? error.message
          : getGeolocationErrorMessage(null),
      );
    } finally {
      setGettingLocation(false);
    }
  };

  const pinErrorId = `${idPrefix}-pin-error`;
  const pinHelpId = `${idPrefix}-pin-help`;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {isCheckIn ? (
            <Clock className="h-5 w-5 text-success" aria-hidden="true" />
          ) : (
            <LogOut className="h-5 w-5 text-danger" aria-hidden="true" />
          )}
          {actionLabel}
        </CardTitle>
        <CardDescription>
          {isCheckIn
            ? "Record your arrival time and location"
            : "Record your departure time and location"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            void submitHandler(event);
          }}
          className="space-y-6"
          noValidate
        >
          <EmployeeSearchField
            selected={selectedEmployee}
            onSelect={(employee) => {
              setSelectedEmployee(employee);
              if (employee) {
                setFieldErrors((previous) => ({
                  ...previous,
                  employee: undefined,
                }));
              }
            }}
            disabled={submitting}
            externalError={fieldErrors.employee}
          />

          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-designation`}
              className="text-sm font-medium text-text"
            >
              Designation
            </label>
            <Input
              id={`${idPrefix}-designation`}
              type="text"
              value={selectedEmployee?.designation ?? ""}
              placeholder="Select your name to see your designation"
              readOnly
              aria-readonly="true"
              className="bg-slate-50"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-pin`}
              className="text-sm font-medium text-text"
            >
              Attendance PIN *
            </label>
            <Input
              id={`${idPrefix}-pin`}
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="off"
              placeholder="Enter your 6-digit PIN"
              disabled={submitting}
              aria-invalid={errors.pin ? true : undefined}
              aria-describedby={
                errors.pin ? `${pinHelpId} ${pinErrorId}` : pinHelpId
              }
              {...register("pin")}
            />
            <p id={pinHelpId} className="text-xs text-text-muted">
              A 6-digit Attendance PIN is required for check-in and check-out.
            </p>
            {errors.pin?.message && (
              <p
                id={pinErrorId}
                role="alert"
                className="text-xs text-danger-dark"
              >
                {errors.pin.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-text">
              Location *
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void handleGetLocation();
              }}
              disabled={gettingLocation || submitting}
              aria-busy={gettingLocation}
            >
              {gettingLocation ? (
                <>
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Getting location...
                </>
              ) : location ? (
                <>
                  <MapPin
                    className="mr-2 h-4 w-4 text-success"
                    aria-hidden="true"
                  />
                  Recapture Location
                </>
              ) : (
                <>
                  <MapPin className="mr-2 h-4 w-4" aria-hidden="true" />
                  Capture Location
                </>
              )}
            </Button>
            {location && (
              <div className="text-xs text-text-muted mt-1 space-y-0.5">
                <p>
                  Lat: {location.latitude.toFixed(6)}, Lng:{" "}
                  {location.longitude.toFixed(6)}
                </p>
                <p>
                  Accuracy: ±{Math.round(location.accuracy_m)} m
                </p>
              </div>
            )}
            <p className="text-xs text-text-muted">
              Location is recorded with your attendance entry.
            </p>
            {locationError && (
              <p role="alert" className="text-xs text-danger-dark">
                {locationError}
              </p>
            )}
          </div>

          {message && (
            <div
              role={message.type === "error" ? "alert" : "status"}
              aria-live={message.type === "error" ? "assertive" : "polite"}
              className={`p-4 rounded-lg ${
                message.type === "success"
                  ? "bg-success/10 text-success-dark border border-success/20"
                  : "bg-danger/10 text-danger-dark border border-danger/20"
              }`}
            >
              {message.text}
            </div>
          )}

          <Button
            type="submit"
            variant="success"
            size="lg"
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                {isCheckIn ? "Checking in..." : "Checking out..."}
              </>
            ) : (
              actionLabel
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
