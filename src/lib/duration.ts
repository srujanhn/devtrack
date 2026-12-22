/**
 * Reads what people type into a time box. Returns whole minutes, or null when
 * the text isn't a duration. A bare number means hours: "1.5" is 90 minutes.
 */
export function parseDuration(input: string): number | null {
  const text = input.trim().toLowerCase().replace(",", ".");
  if (text === "") return 0;

  if (/^\d*\.?\d+$|^\d+\.$/.test(text)) return Math.round(Number(text) * 60);

  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);

  const units = /^(?:(\d*\.?\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/.exec(text);
  if (units && (units[1] || units[2])) {
    return Math.round(Number(units[1] ?? 0) * 60) + Number(units[2] ?? 0);
  }
  return null;
}

/** 90 becomes "1h 30m". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}
