export const OSLO_TIME_ZONE = "Europe/Oslo";
export const OSLO_LOCALE = "nb-NO";

const partsFormatter = new Intl.DateTimeFormat(OSLO_LOCALE, {
  timeZone: OSLO_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat(OSLO_LOCALE, {
  timeZone: OSLO_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(OSLO_LOCALE, {
  timeZone: OSLO_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const longDateFormatter = new Intl.DateTimeFormat(OSLO_LOCALE, {
  timeZone: OSLO_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Formats a calendar date (`YYYY-MM-DD`) as `man. 8. des.` without shifting days. */
const shortDateFormatter = new Intl.DateTimeFormat(OSLO_LOCALE, {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** Formats a calendar date (`YYYY-MM-DD`) for pickers and lists. */
export function formatDateLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);

  return shortDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export type OsloDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/** Reads the wall-clock time in Europe/Oslo for a given instant. */
export function getOsloParts(date: Date): OsloDateParts {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};

  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== "literal") {
      parts[part.type] = Number(part.value);
    }
  }

  return {
    year: parts.year ?? 0,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

/**
 * Difference between the Oslo wall clock and UTC at the given instant, in
 * milliseconds. Positive values mean Oslo is ahead of UTC.
 */
function getOsloOffsetMs(date: Date): number {
  const parts = getOsloParts(date);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  // formatToParts omits milliseconds, so compare against whole seconds.
  const instant = Math.floor(date.getTime() / 1000) * 1000;

  return asUtc - instant;
}

/**
 * Converts a wall-clock time in Europe/Oslo to the matching UTC instant.
 * Runs the offset lookup twice so dates on and around DST changes resolve to
 * the offset that is valid at the resulting instant.
 */
export function osloLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);
  const firstOffset = getOsloOffsetMs(new Date(utcGuess));
  const firstResult = new Date(utcGuess - firstOffset);
  const secondOffset = getOsloOffsetMs(firstResult);

  if (secondOffset === firstOffset) {
    return firstResult;
  }

  return new Date(utcGuess - secondOffset);
}

/** Converts an Oslo date (`YYYY-MM-DD`) and minutes from midnight to UTC. */
export function osloDateTimeToUtc(date: string, minutesFromMidnight: number): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

  if (!match) {
    throw new Error(`Invalid date, expected YYYY-MM-DD: ${date}`);
  }

  if (minutesFromMidnight < 0 || minutesFromMidnight >= 24 * 60) {
    throw new Error(`Minutes must be between 0 and 1439: ${minutesFromMidnight}`);
  }

  const [, year, month, day] = match;
  const hour = Math.floor(minutesFromMidnight / 60);
  const minute = minutesFromMidnight % 60;

  return osloLocalToUtc(
    Number(year),
    Number(month),
    Number(day),
    hour,
    minute,
  );
}

/** Formats the Oslo calendar date as `YYYY-MM-DD`, for database date columns. */
export function toOsloDateString(date: Date): string {
  const parts = getOsloParts(date);
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");

  return `${parts.year}-${month}-${day}`;
}

/** ISO weekday in Oslo: 1 = Monday, 7 = Sunday. */
export function getIsoWeekday(date: Date): number {
  const parts = getOsloParts(date);
  const weekday = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay();

  return weekday === 0 ? 7 : weekday;
}

/** Formats a date as `08.12.2026` in Norwegian style. */
export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

/** Formats the time as `14:30` in Europe/Oslo. */
export function formatTime(date: Date): string {
  return timeFormatter.format(date);
}

/** Formats a long date such as `tirsdag 8. desember 2026`. */
export function formatLongDate(date: Date): string {
  return longDateFormatter.format(date);
}

/** Formats a full date and time such as `tirsdag 8. desember 2026 kl. 14:30`. */
export function formatDateTime(date: Date): string {
  return `${formatLongDate(date)} kl. ${formatTime(date)}`;
}
