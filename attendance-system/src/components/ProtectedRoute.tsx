import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/auth";
import SessionLoading from "./SessionLoading";

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, sessionExpired } = useAuth();

  if (status === "checking") {
    return <SessionLoading />;
  }

  if (status === "unauthenticated") {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={sessionExpired ? { reason: "expired" } : undefined}
      />
    );
  }

  return <>{children}</>;
}
