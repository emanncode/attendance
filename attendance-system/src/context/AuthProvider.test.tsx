import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthProvider from "./AuthProvider";
import { useAuth } from "./auth";

const mocks = vi.hoisted(() => ({
  adminLogin: vi.fn(),
  adminLogout: vi.fn(),
  getAdminSession: vi.fn(),
  setAdminUnauthorizedHandler: vi.fn(),
  setCsrfToken: vi.fn(),
}));

vi.mock("@/services/api", () => mocks);

function AuthState() {
  const auth = useAuth();
  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="username">{auth.username ?? "none"}</span>
      <span data-testid="expired">{String(auth.sessionExpired)}</span>
      <button onClick={() => void auth.logout()}>Log out</button>
    </div>
  );
}

function renderAuthState() {
  return render(
    <AuthProvider>
      <AuthState />
    </AuthProvider>,
  );
}

describe("administrator session provider", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.adminLogout.mockResolvedValue({ success: true, data: null });
  });

  it("restores an active server session and its in-memory CSRF token", async () => {
    mocks.getAdminSession.mockResolvedValue({
      success: true,
      data: {
        username: "synthetic-admin",
        csrf_token: "synthetic-csrf-token",
        expires_at: "2026-12-20 00:00:00",
      },
    });

    renderAuthState();

    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("authenticated"));
    expect(screen.getByTestId("username").textContent).toBe("synthetic-admin");
    expect(mocks.setCsrfToken).toHaveBeenCalledWith("synthetic-csrf-token");
  });

  it("clears local auth state after logout", async () => {
    mocks.getAdminSession.mockResolvedValue({
      success: true,
      data: {
        username: "synthetic-admin",
        csrf_token: "synthetic-csrf-token",
        expires_at: "2026-12-20 00:00:00",
      },
    });

    renderAuthState();
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("authenticated"));
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("unauthenticated"));
    expect(mocks.adminLogout).toHaveBeenCalledOnce();
    expect(mocks.setCsrfToken).toHaveBeenLastCalledWith(null);
  });

  it("clears authentication when an admin endpoint reports an expired session", async () => {
    mocks.getAdminSession.mockResolvedValue({
      success: true,
      data: {
        username: "synthetic-admin",
        csrf_token: "synthetic-csrf-token",
        expires_at: "2026-12-20 00:00:00",
      },
    });
    let unauthorizedHandler: (() => void) | null = null;
    mocks.setAdminUnauthorizedHandler.mockImplementation((handler) => {
      unauthorizedHandler = handler;
    });

    renderAuthState();
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("authenticated"));
    act(() => unauthorizedHandler?.());

    expect(screen.getByTestId("status").textContent).toBe("unauthenticated");
    expect(screen.getByTestId("expired").textContent).toBe("true");
    expect(mocks.setCsrfToken).toHaveBeenLastCalledWith(null);
  });
});
