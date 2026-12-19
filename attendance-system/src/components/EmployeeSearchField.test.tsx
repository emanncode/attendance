import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import EmployeeSearchField from "./EmployeeSearchField";
import { searchEmployees } from "@/services/api";

vi.mock("@/services/api", () => ({
  searchEmployees: vi.fn(),
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

const mockedSearch = vi.mocked(searchEmployees);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("employee search field", () => {
  it("supports labelled keyboard search and selection", async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    mockedSearch.mockResolvedValue({
      success: true,
      data: [{ id: 7, employee_name: "Alex Doe", designation: "Engineer" }],
    });
    render(<EmployeeSearchField selected={null} onSelect={onSelect} />);
    const input = screen.getByRole("combobox", { name: /Full Name/ });
    expect(input.getAttribute("aria-describedby")).toContain("employee-help");
    fireEvent.change(input, { target: { value: "Alex" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    const option = screen.getByRole("option", { name: /Alex Doe/ });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(option.getAttribute("aria-selected")).toBe("true");
    expect(input.getAttribute("aria-activedescendant")).toBe(option.id);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith({ id: 7, employee_name: "Alex Doe", designation: "Engineer" });
  });

  it("announces failed searches and allows keyboard dismissal", async () => {
    vi.useFakeTimers();
    mockedSearch.mockRejectedValue(new Error("offline"));
    render(<EmployeeSearchField selected={null} onSelect={vi.fn()} />);
    const input = screen.getByRole("combobox", { name: /Full Name/ });
    fireEvent.change(input, { target: { value: "Alex" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("aria-expanded")).toBe("false");
  });
});
