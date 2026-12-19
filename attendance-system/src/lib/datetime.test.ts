import { describe, expect, it } from "vitest";
import {
  compareServerDateTimes,
  getLagosDate,
  getMonthLabel,
  getQuickFilterRange,
  validateDateRange,
} from "./datetime";

describe("attendance date helpers", () => {
  it("uses the Lagos calendar date for an instant", () => {
    expect(getLagosDate(new Date("2026-12-18T23:30:00.000Z"))).toBe("2026-12-19");
  });

  it("builds stable date filters and rejects invalid ranges", () => {
    expect(getQuickFilterRange("today", "2026-06-15")).toEqual({
      startDate: "2026-06-15",
      endDate: "2026-06-15",
    });
    expect(validateDateRange("2026-06-16", "2026-06-15")).toContain("on or before");
    expect(validateDateRange("2026-02-30", "2026-03-01")).toContain("valid");
  });

  it("compares attendance date-times and labels months across years", () => {
    expect(compareServerDateTimes("2026-01-01 09:00:00", "2025-12-31 23:00:00")).toBeGreaterThan(0);
    expect(getMonthLabel(2025, 0)).toBe("Jan 2025");
  });
});
