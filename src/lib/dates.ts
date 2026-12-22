/**
 * Calendar days are passed around as "YYYY-MM-DD" strings, so a due date is the
 * same day for everyone, whatever their time zone.
 */
const pad = (value: number) => String(value).padStart(2, "0");

export const toDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const today = () => toDay(new Date());

/** Midday, so that daylight saving changes can't move it to another day. */
export function fromDay(day: string): Date {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

export function addDays(day: string, amount: number): string {
  const date = fromDay(day);
  date.setDate(date.getDate() + amount);
  return toDay(date);
}

/** The Monday of the week that holds this day. */
export function startOfWeek(day: string): string {
  const weekday = (fromDay(day).getDay() + 6) % 7;
  return addDays(day, -weekday);
}

export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** Six full weeks, Monday first, that cover the month. `month` is "YYYY-MM". */
export function monthGrid(month: string): string[] {
  const start = startOfWeek(`${month}-01`);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function addMonths(month: string, amount: number): string {
  const [year = 1970, value = 1] = month.split("-").map(Number);
  const date = new Date(year, value - 1 + amount, 1, 12);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** True for real days only: "2026-02-30" is not one. */
export function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(fromDay(value)) === value;
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", options);
  return (day: string) => formatter.format(fromDay(day));
};

export const formatDay = format({ day: "numeric", month: "short" });
export const formatDayLong = format({ day: "numeric", month: "long", year: "numeric" });
export const formatWeekday = format({ weekday: "short" });
export const formatMonth = (month: string) => format({ month: "long", year: "numeric" })(`${month}-01`);

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return formatDayLong(toDay(new Date(iso)));
}
