import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SessionLoading from "@/components/SessionLoading";
import { useAuth } from "@/context/auth";
import { getApiErrorMessage } from "@/services/api";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function AdminLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { status, sessionExpired, login } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
    mode: "onSubmit",
  });

  const locationState = location.state as { reason?: string } | null;
  const showExpiredNotice =
    sessionExpired || locationState?.reason === "expired";

  if (status === "checking") {
    return <SessionLoading />;
  }

  if (status === "authenticated") {
    return <Navigate to="/admin" replace />;
  }

  const onValid = async (values: LoginValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setServerError("");
    try {
      await login({ username: values.username.trim(), password: values.password });
      navigate("/admin", { replace: true });
    } catch (error: unknown) {
      setServerError(
        getApiErrorMessage(error, "Invalid username or password."),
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
    <div
      className="min-h-screen flex items-center justify-center overflow-hidden relative p-6"
      style={{
        background:
          "linear-gradient(135deg, #0d2150 0%, #0a1628 55%, #081120 100%)",
      }}
    >
      {/* Ambient Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute top-[10%] left-[15%] w-105 h-105 rounded-full blur-3xl"
          style={{
            background: "rgba(255,107,0,0.08)",
          }}
        />
        <div
          className="absolute bottom-[5%] right-[10%] w-100 h-100 rounded-full blur-3xl"
          style={{
            background: "rgba(255,107,0,0.06)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at center, rgba(255,255,255,0.03) 0%, transparent 60%)",
          }}
        />
      </div>

      {/* Floating Glass Card */}
      <div className="relative z-10 w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-5xl font-bold tracking-tight text-white mb-3">
            ROUVOO<span className="text-primary">.</span>
          </h1>
          <p className="text-white/50 text-sm tracking-wide">
            Attendance Management System
          </p>
        </div>

        {/* Main Card */}
        <div
          className="relative overflow-hidden rounded-4xl border border-white/10 backdrop-blur-2xl p-8 md:p-10"
          style={{
            background: "rgba(255,255,255,0.82)",
            boxShadow:
              "0 20px 60px rgba(0,0,0,0.35), 0 10px 30px rgba(15,23,42,0.15)",
          }}
        >
          {/* Inner Glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.35) 0%, transparent 100%)",
            }}
          />

          <div className="relative z-10">
            {/* Header */}
            <div className="mb-8">
              <h2 className="text-4xl font-bold tracking-tight text-slate-900 mb-3 leading-tight">
                Welcome back
              </h2>
              <p className="text-slate-500 text-sm leading-relaxed">
                Login to access the admin dashboard and manage employee
                attendance records.
              </p>
            </div>

            {showExpiredNotice && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
              >
                Your session has expired. Please log in again.
              </div>
            )}

            {/* Form */}
            <form
              onSubmit={(event) => {
                void submitHandler(event);
              }}
              className="space-y-5"
              noValidate
            >
              {/* Username */}
              <div className="space-y-2">
                <label
                  htmlFor="username"
                  className="text-sm font-semibold text-slate-700"
                >
                  Username
                </label>
                <Input
                  id="username"
                  type="text"
                  placeholder="Enter your username"
                  disabled={submitting}
                  autoComplete="username"
                  aria-invalid={errors.username ? true : undefined}
                  aria-describedby={
                    errors.username ? "username-error" : undefined
                  }
                  className="h-12 rounded-2xl bg-white/70 border-slate-200"
                  {...register("username")}
                />
                {errors.username?.message && (
                  <p
                    id="username-error"
                    role="alert"
                    className="text-xs text-red-600"
                  >
                    {errors.username.message}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:opacity-80 transition-opacity cursor-pointer"
                    onClick={() => setShowHelp(true)}
                  >
                    Forgot Password?
                  </button>
                </div>

                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    disabled={submitting}
                    autoComplete="current-password"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={
                      errors.password ? "password-error" : undefined
                    }
                    className="h-12 rounded-2xl bg-white/70 border-slate-200 pr-12"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    disabled={submitting}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    title={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password?.message && (
                  <p
                    id="password-error"
                    role="alert"
                    className="text-xs text-red-600"
                  >
                    {errors.password.message}
                  </p>
                )}
                {showHelp && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-xs text-slate-600"
                  >
                    Contact your system administrator to reset your password.
                  </p>
                )}
              </div>

              {/* Error */}
              {serverError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
                >
                  {serverError}
                </div>
              )}

              {/* Button */}
              <Button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="w-full h-12 rounded-2xl text-sm font-semibold bg-linear-to-r from-primary to-[#ff7b1f] hover:scale-[1.01] transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                {submitting ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Logging in...
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-4 w-4" aria-hidden="true" />
                    Login to Dashboard
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
