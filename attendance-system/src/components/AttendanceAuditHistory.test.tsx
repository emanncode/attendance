import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AttendanceAuditHistory from "./AttendanceAuditHistory";
import { getAttendanceAuditHistory } from "@/services/api";

vi.mock("@/services/api", () => ({
  getAttendanceAuditHistory: vi.fn(),
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
  getApiErrorStatus: () => undefined,
  notifyAdminUnauthorized: vi.fn(),
}));

const mockedGetHistory = vi.mocked(getAttendanceAuditHistory);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("attendance audit history", () => {
  it("loads history on demand and shows actor, timestamp, reason and snapshots as read-only", async () => {
    mockedGetHistory.mockResolvedValue({
      success: true,
      data: [
        {
          id: 8,
          attendance_id: 12,
          operation: "updated",
          changed_at: "2026-12-19 10:20:30",
          reason: "Corrected after supervisor review",
          before_values: {
            employee_id: 4,
            date: "2026-12-18",
            check_in_time: "2026-12-18 09:00:00",
            check_out_time: null,
          },
          after_values: {
            employee_id: 4,
            date: "2026-12-18",
            check_in_time: "2026-12-18 08:55:00",
            check_out_time: null,
          },
          admin_id: 2,
          admin_username: "manager",
        },
      ],
    });

    render(<AttendanceAuditHistory attendanceId={12} employeeName="Ada Example" />);
    expect(mockedGetHistory).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "View change history for Ada Example" }));

    expect(await screen.findByRole("heading", { name: "Attendance Change History" })).toBeTruthy();
    expect(await screen.findByText("By manager · Admin #2")).toBeTruthy();
    expect(screen.getByText("2026-12-19 10:20:30")).toBeTruthy();
    expect(screen.getByText("Corrected after supervisor review")).toBeTruthy();
    expect(screen.getByText("2026-12-18 09:00:00")).toBeTruthy();
    expect(screen.getByText("2026-12-18 08:55:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /edit|delete/i })).toBeNull();
  });

  it("shows a loading state and a useful empty state", async () => {
    let resolveRequest: ((value: { success: true; data: [] }) => void) | undefined;
    mockedGetHistory.mockReturnValue(new Promise((resolve) => { resolveRequest = resolve; }));
    render(<AttendanceAuditHistory attendanceId={12} employeeName="Ada Example" />);
    fireEvent.click(screen.getByRole("button", { name: /view change history/i }));
    expect(screen.getByRole("status").textContent).toContain("Loading history");
    resolveRequest?.({ success: true, data: [] });
    expect(await screen.findByText(/No administrator changes have been recorded/)).toBeTruthy();
  });

  it("announces request failures and allows retry by reopening", async () => {
    mockedGetHistory.mockRejectedValueOnce(new Error("network failure"));
    render(<AttendanceAuditHistory attendanceId={12} employeeName="Ada Example" />);
    fireEvent.click(screen.getByRole("button", { name: /view change history/i }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    mockedGetHistory.mockResolvedValueOnce({ success: true, data: [] });
    fireEvent.click(screen.getByRole("button", { name: /view change history/i }));
    expect(await screen.findByText(/No administrator changes have been recorded/)).toBeTruthy();
  });
});
