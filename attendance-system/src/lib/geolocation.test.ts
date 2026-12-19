import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureCurrentPosition,
  getGeolocationErrorMessage,
  GEOLOCATION_OPTIONS,
  isCapturedLocationStale,
} from "./geolocation";

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "geolocation");
});

describe("geolocation behavior", () => {
  it("captures coordinates and requests a fresh high-accuracy fix", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 6.5, longitude: 3.4, accuracy: 12 } as GeolocationCoordinates,
        timestamp: Date.parse("2026-12-19T09:00:00.000Z"),
      } as GeolocationPosition);
    });
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });

    await expect(captureCurrentPosition()).resolves.toEqual({
      latitude: 6.5,
      longitude: 3.4,
      accuracy_m: 12,
      captured_at: "2026-12-19T09:00:00.000Z",
    });
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      GEOLOCATION_OPTIONS,
    );
    expect(GEOLOCATION_OPTIONS).toMatchObject({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });

  it.each([
    [1, "permission was denied"],
    [2, "currently unavailable"],
    [3, "timed out"],
  ])("explains browser location error %s", async (code, message) => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_success: PositionCallback, failure: PositionErrorCallback) =>
          failure({ code, message: "browser error", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }),
      },
    });
    await expect(captureCurrentPosition()).rejects.toThrow(message);
  });

  it("rejects unsupported devices and identifies stale location fixes", async () => {
    await expect(captureCurrentPosition()).rejects.toThrow("not supported by this browser");
    expect(getGeolocationErrorMessage()).toContain("not supported by this browser");
    expect(isCapturedLocationStale("not-a-date", Date.now())).toBe(true);
    expect(isCapturedLocationStale("2026-12-19T08:00:00.000Z", Date.parse("2026-12-19T08:06:00.000Z"))).toBe(true);
    expect(isCapturedLocationStale("2026-12-19T08:00:00.000Z", Date.parse("2026-12-19T08:04:00.000Z"))).toBe(false);
  });
});
