import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminLogin } from "@/services/api";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";

export default function AdminLogin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    // Note: Since we use HttpOnly cookies, we can't check the token directly.
    // We rely on the admin_username for the initial redirect, but the 
    // Admin dashboard will perform an actual auth check on mount.
    const adminUser = localStorage.getItem("admin_username");
    if (adminUser) {
      navigate("/admin");
    }
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!username.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }

    setLoading(true);

    try {
      const response = await adminLogin({ username, password });

      if (response.success && response.data) {
        localStorage.setItem("admin_username", response.data.username);
        navigate("/admin");
      } else {
        setError(response.message || "Login failed");
      }
    } catch (err: unknown) {
      let errorMessage = "Invalid username or password";
      if (axios.isAxiosError(err)) {
        errorMessage = err.response?.data?.message || errorMessage;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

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

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-5">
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
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  autoComplete="username"
                  className="h-12 rounded-2xl bg-white/70 border-slate-200"
                />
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
                    onClick={() => alert("Contact system administrator")}
                  >
                    Forgot Password?
                  </button>
                </div>

                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    autoComplete="current-password"
                    className="h-12 rounded-2xl bg-white/70 border-slate-200 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={loading}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    title={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {error}
                </div>
              )}

              {/* Button */}
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-2xl text-sm font-semibold bg-linear-to-r from-primary to-[#ff7b1f] hover:scale-[1.01] transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-4 w-4" />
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
