const minute = 60_000;
const hour = minute * 60;
const day = hour * 24;
// Fixed elapsed durations, independent of calendar boundaries and DST.
const week = day * 7;
const month = day * 30;
const year = day * 365;

export function parseTimestamp(value?: string | null): number {
  const iso = value?.trim();
  if (!iso) return NaN;
  // Treat zone-less API datetimes as UTC, while respecting explicit offsets.
  const local = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
  return Date.parse(local.test(iso) ? iso.replace(" ", "T") + "Z" : iso);
}

export function formatRelativeTime(
  value: string | number | null | undefined,
  now = Date.now(),
): string {
  const created = typeof value === "number" ? value : parseTimestamp(value);
  const age = now - created;
  if (!Number.isFinite(age)) return "";
  if (age < minute) return "Just now";
  if (age < hour) return Math.floor(age / minute) + "m";
  if (age < day) return Math.floor(age / hour) + "h";
  if (age < week) return Math.floor(age / day) + "d";
  if (age < month) return Math.floor(age / week) + "w";
  if (age < year) return Math.floor(age / month) + "mo";
  return Math.floor(age / year) + "y";
}
