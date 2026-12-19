import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { AuthContext, type AuthContextValue } from "@/context/auth";

afterEach(cleanup);

function renderRoute(status: AuthContextValue["status"], sessionExpired = false) {
  const value: AuthContextValue = {
    status,
    username: status === "authenticated" ? "manager" : null,
    expiresAt: null,
    sessionExpired,
    login: vi.fn(),
    logout: vi.fn(),
  };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin" element={<ProtectedRoute><h1>Private dashboard</h1></ProtectedRoute>} />
          <Route path="/admin/login" element={<h1>Administrator login</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("protected navigation", () => {
  it("keeps the dashboard hidden while session verification is pending", () => {
    renderRoute("checking");
    expect(screen.getByRole("status").textContent).toContain("Checking your session");
    expect(screen.queryByText("Private dashboard")).toBeNull();
  });

  it("redirects an unauthenticated visitor to administrator login", () => {
    renderRoute("unauthenticated", true);
    expect(screen.getByRole("heading", { name: "Administrator login" })).toBeTruthy();
  });

  it("renders the protected route for an authenticated administrator", () => {
    renderRoute("authenticated");
    expect(screen.getByRole("heading", { name: "Private dashboard" })).toBeTruthy();
  });
});
