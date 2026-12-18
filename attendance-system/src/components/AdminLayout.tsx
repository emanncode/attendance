import { useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth";

interface AdminLayoutProps {
  children: ReactNode;
  currentPage: "dashboard" | "employees";
}

export default function AdminLayout({
  children,
  currentPage,
}: AdminLayoutProps) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);

  const handleLogout = async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try {
      await logout();
      navigate("/admin/login", { replace: true });
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white shadow-sm sticky top-0 z-40">
        <div className="flex items-center justify-between p-4 sm:p-6">
          {/* Left: Logo & Nav */}
          <div className="flex items-center gap-8">
            <h1 className="text-2xl font-bold text-slate-900">
              ROUVOO<span className="text-orange-500">.</span>
            </h1>

            {/* Navigation */}
            <nav className="hidden md:flex gap-2" aria-label="Admin">
              <button
                type="button"
                onClick={() => navigate("/admin")}
                aria-current={currentPage === "dashboard" ? "page" : undefined}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-all cursor-pointer ${
                  currentPage === "dashboard"
                    ? "bg-slate-100 text-slate-900 border-b-2 border-orange-500"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => navigate("/admin/employees")}
                aria-current={currentPage === "employees" ? "page" : undefined}
                className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-all cursor-pointer ${
                  currentPage === "employees"
                    ? "bg-slate-100 text-slate-900 border-b-2 border-orange-500"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                }`}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                Employees
              </button>
            </nav>
          </div>

          {/* Right: Logout Button */}
          <Button
            onClick={() => {
              void handleLogout();
            }}
            disabled={loggingOut}
            aria-busy={loggingOut}
            aria-label="Log out"
            variant="outline"
            className="gap-2 border-2 border-danger-dark text-danger-dark hover:bg-danger-dark hover:text-white"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">
              {loggingOut ? "Logging out..." : "Logout"}
            </span>
          </Button>
        </div>

        {/* Mobile Navigation */}
        <div className="md:hidden border-t border-slate-200 flex">
          <button
            type="button"
            onClick={() => navigate("/admin")}
            aria-current={currentPage === "dashboard" ? "page" : undefined}
            className={`flex-1 px-4 py-3 font-medium text-sm transition-all text-center ${
              currentPage === "dashboard"
                ? "bg-slate-100 text-slate-900 border-b-2 border-orange-500"
                : "text-slate-600"
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/employees")}
            aria-current={currentPage === "employees" ? "page" : undefined}
            className={`flex-1 px-4 py-3 font-medium text-sm flex items-center justify-center gap-2 transition-all ${
              currentPage === "employees"
                ? "bg-slate-100 text-slate-900 border-b-2 border-orange-500"
                : "text-slate-600"
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            Employees
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
