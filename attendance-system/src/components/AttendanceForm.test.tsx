import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AttendanceForm from "./AttendanceForm";
import { checkIn, checkOut } from "@/services/api";
import { captureCurrentPosition } from "@/lib/geolocation";

vi.mock("./EmployeeSearchField", () => ({
  default: ({ onSelect, externalError }: { onSelect: (employee: { id: number; employee_name: string; designation: string }) => void; externalError?: string }) => (
    <div>
      <button type="button" onClick={() => onSelect({ id: 7, employee_name: "Alex Doe", designation: "Engineer" })}>Select Alex Doe</button>
      {externalError && <p role="alert">{externalError}</p>}
    </div>
  ),
}));

vi.mock("@/services/api", () => ({
  checkIn: vi.fn(),
  checkOut: vi.fn(),
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

vi.mock("@/lib/geolocation", () => ({
  captureCurrentPosition: vi.fn(),
  getGeolocationErrorMessage: () => "Location unavailable.",
  isCapturedLocationStale: () => false,
}));

const mockedCheckIn = vi.mocked(checkIn);
const mockedCheckOut = vi.mocked(checkOut);
const mockedCapture = vi.mocked(captureCurrentPosition);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("attendance forms", () => {
  it("validates employee, location and numeric PIN requirements accessibly", async () => {
    render(<AttendanceForm mode="check-in" />);
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));
    expect(await screen.findByText("Select your name from the search results.")).toBeTruthy();
    expect(await screen.findByText("Capture your location before you check in.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Attendance PIN/), { target: { value: "12ab" } });
    fireEvent.click(screen.getByRole("button", { name: "Select Alex Doe" }));
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));
    expect(await screen.findByText("Enter your 6-digit Attendance PIN (numbers only).")).toBeTruthy();
    expect(mockedCheckIn).not.toHaveBeenCalled();
  });

  it("reports location permission failure and sends a successful check-in", async () => {
    mockedCapture.mockRejectedValueOnce(new Error("Location permission was denied."));
    mockedCapture.mockResolvedValueOnce({
      latitude: 6.5,
      longitude: 3.4,
      accuracy_m: 10,
      captured_at: "2026-12-19T09:00:00.000Z",
    });
    mockedCheckIn.mockResolvedValue({ success: true, message: "Checked in successfully." });
    render(<AttendanceForm mode="check-in" />);
    fireEvent.click(screen.getByRole("button", { name: "Capture Location" }));
    expect(await screen.findByText("Location permission was denied.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Capture Location" }));
    expect(await screen.findByText(/Lat: 6.500000, Lng: 3.400000/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Select Alex Doe" }));
    fireEvent.change(screen.getByLabelText(/Attendance PIN/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));
    expect((await screen.findByRole("status")).textContent).toContain("Checked in successfully.");
    expect(mockedCheckIn).toHaveBeenCalledWith({
      employee_id: 7,
      pin: "123456",
      latitude: 6.5,
      longitude: 3.4,
      accuracy_m: 10,
      captured_at: "2026-12-19T09:00:00.000Z",
    });
  });

  it("surfaces check-out failures to the employee", async () => {
    mockedCapture.mockResolvedValue({
      latitude: 6.5,
      longitude: 3.4,
      accuracy_m: 10,
      captured_at: "2026-12-19T09:00:00.000Z",
    });
    mockedCheckOut.mockRejectedValue(new Error("No active check-in record found."));
    render(<AttendanceForm mode="check-out" />);
    fireEvent.click(screen.getByRole("button", { name: "Capture Location" }));
    await screen.findByText(/Lat: 6.500000, Lng: 3.400000/);
    fireEvent.click(screen.getByRole("button", { name: "Select Alex Doe" }));
    fireEvent.change(screen.getByLabelText(/Attendance PIN/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Check Out" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Failed to check out. Please try again.");
    expect(mockedCheckOut).toHaveBeenCalledTimes(1);
  });
});
