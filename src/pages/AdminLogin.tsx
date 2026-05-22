import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminLogin } from "@/services/api";
import { Loader2, Lock } from "lucide-react";

export default function AdminLogin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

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
        localStorage.setItem("admin_token", response.data.token);
        localStorage.setItem("admin_username", response.data.username);

        navigate("/admin");
      } else {
        setError(response.message || "Login failed");
      }
    } catch (err: any) {
      setError(err.response?.data?.message || "Invalid username or password");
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
          className="absolute top-[10%] left-[15%] w-[420px] h-[420px] rounded-full blur-3xl"
          style={{
            background: "rgba(255,107,0,0.08)",
          }}
        />

        <div
          className="absolute bottom-[5%] right-[10%] w-[400px] h-[400px] rounded-full blur-3xl"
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
          {/* <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-xl mb-5">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-medium text-white/70 tracking-wide">
              Secure Admin Portal
            </span>
          </div> */}

          <h1 className="text-5xl font-bold tracking-tight text-white mb-3">
            ROUVOO<span className="text-primary">.</span>
          </h1>

          <p className="text-white/50 text-sm tracking-wide">
            Attendance Management System
          </p>
        </div>

        {/* Main Card */}
        <div
          className="relative overflow-hidden rounded-[32px] border border-white/10 backdrop-blur-2xl p-8 md:p-10"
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
                    className="text-xs font-medium text-primary hover:opacity-80 transition-opacity"
                    onClick={() => alert("Contact system administrator")}
                  >
                    Forgot Password?
                  </button>
                </div>

                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  autoComplete="current-password"
                  className="h-12 rounded-2xl bg-white/70 border-slate-200"
                />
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
                className="w-full h-12 rounded-2xl text-sm font-semibold bg-gradient-to-r from-[#FF6B00] to-[#ff7b1f] hover:scale-[1.01] transition-all duration-300 shadow-lg hover:shadow-xl"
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

            {/* Footer */}
            <div className="mt-8 pt-6 border-t border-slate-200/70 text-center">
              <button
                onClick={() => navigate("/")}
                className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
              >
                ← Back to Employee Portal
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
