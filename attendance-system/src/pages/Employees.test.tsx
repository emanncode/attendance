import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Employees from "./Employees";
import { AuthContext } from "@/context/auth";
import { deleteEmployee, getAdminEmployees } from "@/services/api";

vi.mock("@/services/api", () => ({
  deleteEmployee: vi.fn(),
  getAdminEmployees: vi.fn(),
  importEmployees: vi.fn(),
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
  getApiErrorStatus: () => undefined,
  notifyAdminUnauthorized: vi.fn(),
}));
vi.mock("@/components/AddEmployeeDialog", () => ({ default: () => null }));
vi.mock("@/components/SetPinDialog", () => ({ default: () => null }));

const mockedGetEmployees = vi.mocked(getAdminEmployees);
const mockedDeleteEmployee = vi.mocked(deleteEmployee);

const employee = {
  id: 5,
  employee_name: "Alex Doe",
  designation: "Engineer",
  email: null,
  has_pin: true,
  is_active: 1,
  created_at: "2026-12-01 09:00:00",
};

function renderEmployees() {
  return render(
    <AuthContext.Provider value={{
      status: "authenticated",
      username: "manager",
      expiresAt: null,
      sessionExpired: false,
      login: vi.fn(),
      logout: vi.fn(),
    }}>
      <MemoryRouter initialEntries={["/admin/employees"]}>
        <Employees />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("employee management page", () => {
  it("shows a retryable load error and recovers on retry", async () => {
    mockedGetEmployees
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ success: true, data: [] });
    renderEmployees();
    expect((await screen.findByRole("alert")).textContent).toContain("Failed to load employees");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No active employees found")).toBeTruthy();
  });

  it("confirms deactivation, preserves attendance history messaging, and refreshes employees", async () => {
    mockedGetEmployees
      .mockResolvedValueOnce({ success: true, data: [employee] })
      .mockResolvedValueOnce({ success: true, data: [] });
    mockedDeleteEmployee.mockResolvedValue({ success: true });
    renderEmployees();
    expect(await screen.findByText("Alex Doe")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete Alex Doe" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    expect((await screen.findByRole("status")).textContent).toContain("Attendance history is retained");
    expect(mockedDeleteEmployee).toHaveBeenCalledWith(5);
    expect(await screen.findByText("No active employees found")).toBeTruthy();
  });
});
