export interface CapturedLocation {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
}

export const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 0,
};

/** Captured fixes older than this are rejected and the user must recapture. */
export const LOCATION_MAX_AGE_MS = 5 * 60 * 1000;

export function getGeolocationErrorMessage(
  error?: Pick<GeolocationPositionError, "code"> | null,
): string {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return "Geolocation is not supported by this browser. Use a supported browser or device to record attendance.";
  }
  if (!error) {
    return "Unable to get your location. Please try again.";
  }
  switch (error.code) {
    case 1:
      return "Location permission was denied. Allow location access in your browser settings and try again.";
    case 2:
      return "Your location is currently unavailable. Check that location services are enabled and try again.";
    case 3:
      return "Getting your location timed out. Please try again.";
    default:
      return "Unable to get your location. Please try again.";
  }
}

export function captureCurrentPosition(): Promise<CapturedLocation> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(
      new Error(getGeolocationErrorMessage(null)),
    );
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const timestamp = Number.isFinite(position.timestamp)
          ? position.timestamp
          : Date.now();
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy_m: position.coords.accuracy,
          captured_at: new Date(timestamp).toISOString(),
        });
      },
      (error) => {
        reject(new Error(getGeolocationErrorMessage(error)));
      },
      GEOLOCATION_OPTIONS,
    );
  });
}

export function isCapturedLocationStale(
  capturedAt: string,
  nowMs: number = Date.now(),
): boolean {
  const capturedMs = new Date(capturedAt).getTime();
  if (!Number.isFinite(capturedMs)) return true;
  if (nowMs - capturedMs > LOCATION_MAX_AGE_MS) return true;
  return false;
}
