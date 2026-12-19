export const LAGOS_TIME_ZONE = "Africa/Lagos";
export const ON_TIME_THRESHOLD = "09:30:00";
export const EARLY_DEPARTURE_THRESHOLD = "17:00:00";

export interface ServerDateTimeParts {
  date: string | null;
  time: string;
  hours: number;
  minutes: number;
  seconds: number;
  /** Elapsed-time key treating the Lagos wall-clock value as UTC. */
  epoch: number;
}

const lagosDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: LAGOS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Returns the current (or given) calendar date in Africa/Lagos as YYYY-MM-DD. */
export function getLagosDate(date: Date = new Date()): string {
  const parts = lagosDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function parseDateString(dateStr: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}`;
}

/** Shifts a YYYY-MM-DD date string by calendar days/months/years. */
export function shiftDateString(
  dateStr: string,
  delta: { days?: number; months?: number; years?: number },
): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  const date = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0),
  );
  if (delta.days) date.setUTCDate(date.getUTCDate() + delta.days);
  if (delta.months) date.setUTCMonth(date.getUTCMonth() + delta.months);
  if (delta.years) date.setUTCFullYear(date.getUTCFullYear() + delta.years);
  return formatUtcDate(date);
}

export type QuickFilter = "today" | "week" | "month" | "year";

export function getQuickFilterRange(
  filter: QuickFilter,
  today: string = getLagosDate(),
): { startDate: string; endDate: string } {
  if (filter === "today") {
    return { startDate: today, endDate: today };
  }
  if (filter === "week") {
    return { startDate: shiftDateString(today, { days: -7 }), endDate: today };
  }
  if (filter === "month") {
    return {
      startDate: shiftDateString(today, { months: -1 }),
      endDate: today,
    };
  }
  return {
    startDate: shiftDateString(today, { years: -1 }),
    endDate: today,
  };
}

export function validateDateRange(
  startDate: string,
  endDate: string,
): string | null {
  if (!startDate && !endDate) return null;
  if (!startDate || !endDate) {
    return "Select both a start date and an end date, or leave both empty.";
  }
  if (!parseDateString(startDate) || !parseDateString(endDate)) {
    return "Enter valid start and end dates.";
  }
  if (startDate > endDate) {
    return "Start date must be on or before the end date.";
  }
  return null;
}

function buildParts(
  date: string | null,
  hours: number,
  minutes: number,
  seconds: number,
): ServerDateTimeParts | null {
  if (
    hours > 23 ||
    minutes > 59 ||
    seconds > 59 ||
    hours < 0 ||
    minutes < 0 ||
    seconds < 0
  ) {
    return null;
  }
  let epoch: number;
  if (date) {
    const parsedDate = parseDateString(date);
    if (!parsedDate) return null;
    epoch = Date.UTC(
      parsedDate.year,
      parsedDate.month - 1,
      parsedDate.day,
      hours,
      minutes,
      seconds,
    );
  } else {
    epoch = hours * 3600 + minutes * 60 + seconds;
  }
  return {
    date,
    time: `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`,
    hours,
    minutes,
    seconds,
    epoch,
  };
}

/**
 * Parses server datetimes in the form "YYYY-MM-DD HH:mm:ss" (Africa/Lagos
 * wall-clock time, no offset) as well as ISO-style "T" separators and
 * time-only values. Returns null for invalid input.
 */
export function parseServerDateTime(
  value: string | null | undefined,
): ServerDateTimeParts | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateTime =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/.exec(
      trimmed,
    );
  if (dateTime) {
    return buildParts(
      dateTime[1],
      Number(dateTime[2]),
      Number(dateTime[3]),
      dateTime[4] ? Number(dateTime[4]) : 0,
    );
  }

  const timeOnly = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (timeOnly) {
    return buildParts(
      null,
      Number(timeOnly[1]),
      Number(timeOnly[2]),
      timeOnly[3] ? Number(timeOnly[3]) : 0,
    );
  }

  return null;
}

export function getTimePart(
  value: string | null | undefined,
): string | null {
  return parseServerDateTime(value)?.time ?? null;
}

export function formatTime12h(value: string | null | undefined): string {
  if (!value) return "-";
  const parsed = parseServerDateTime(value);
  if (!parsed) return value;
  const suffix = parsed.hours >= 12 ? "PM" : "AM";
  const hour12 = parsed.hours % 12 === 0 ? 12 : parsed.hours % 12;
  return `${pad2(hour12)}:${pad2(parsed.minutes)} ${suffix}`;
}

export function formatDateDisplay(dateStr: string): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  return `${MONTH_NAMES[parsed.month - 1]} ${pad2(parsed.day)}, ${parsed.year}`;
}

export function calculateWorkHours(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
): string {
  const start = parseServerDateTime(checkIn);
  const end = parseServerDateTime(checkOut);
  if (!start || !end) return "-";
  const diffMs = end.epoch - start.epoch;
  if (diffMs < 0) return "-";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${minutes}m`;
}

export function isOnTime(
  checkIn: string | null | undefined,
  threshold: string = ON_TIME_THRESHOLD,
): boolean {
  const time = getTimePart(checkIn);
  return time !== null && time <= threshold;
}

export function isLateArrival(
  checkIn: string | null | undefined,
  threshold: string = ON_TIME_THRESHOLD,
): boolean {
  const time = getTimePart(checkIn);
  return time !== null && time > threshold;
}

export function isEarlyDeparture(
  checkOut: string | null | undefined,
  recordDate?: string | null,
  threshold: string = EARLY_DEPARTURE_THRESHOLD,
): boolean {
  const parsed = parseServerDateTime(checkOut);
  if (!parsed) return false;
  if (recordDate && parsed.date && parsed.date > recordDate) {
    return false;
  }
  return parsed.time < threshold;
}

/** Converts a server datetime to a value accepted by datetime-local inputs. */
export function toDatetimeLocalValue(
  value: string | null | undefined,
): string {
  const parsed = parseServerDateTime(value);
  if (!parsed || !parsed.date) return "";
  return `${parsed.date}T${parsed.time}`;
}

/** Converts a datetime-local input value to "YYYY-MM-DD HH:mm:ss". */
export function fromDatetimeLocalValue(value: string): string | null {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const parts = parseServerDateTime(
    `${match[1]} ${match[2]}:${match[3]}:${match[4] ?? "00"}`,
  );
  if (!parts || !parts.date) return null;
  return `${parts.date} ${parts.time}`;
}

export function compareServerDateTimes(
  first: string,
  second: string,
): number | null {
  const a = parseServerDateTime(first);
  const b = parseServerDateTime(second);
  if (!a || !b) return null;
  return a.epoch - b.epoch;
}

export function getWeekdayLabel(dateStr: string): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return WEEKDAY_NAMES[date.getUTCDay()] ?? dateStr;
}

export function getMonthLabel(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[((monthIndex % 12) + 12) % 12]} ${year}`;
}

export function getMonthKeyParts(date: Date): { year: number; month: number } {
  const parts = lagosDateFormatter.formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value ?? "1970"),
    month: Number(
      parts.find((part) => part.type === "month")?.value ?? "01",
    ),
  };
}

/** Returns the Lagos current hour/minute from an instant. */
export function getLagosHourMinute(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = lagosDateFormatter.formatToParts(date);
  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LAGOS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value ?? "1970"),
    month: Number(parts.find((part) => part.type === "month")?.value ?? "01"),
    day: Number(parts.find((part) => part.type === "day")?.value ?? "01"),
    hour: Number(
      timeParts.find((part) => part.type === "hour")?.value ?? "00",
    ),
    minute: Number(
      timeParts.find((part) => part.type === "minute")?.value ?? "00",
    ),
  };
}
