import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { addDays, addMonths, isDay, monthGrid, startOfWeek, timeAgo, weekDays } from "@/lib/dates";
import { formatDuration, parseDuration } from "@/lib/duration";
import { canAssignRole } from "@/lib/permissions";
import { hit } from "@/lib/rate-limit";
import { safeNext } from "@/lib/safe-next";

describe("durations", () => {
  it.each([
    ["", 0],
    ["2", 120],
    ["1.5", 90],
    ["1,5", 90],
    [".25", 15],
    ["1h 30m", 90],
    ["1h30", null],
    ["45m", 45],
    ["2 hours", 120],
    ["1:15", 75],
    ["1:75", null],
    ["-1", null],
    ["soon", null],
    ["h", null],
  ])("reads %j as %j minutes", (text, minutes) => {
    expect(parseDuration(text)).toBe(minutes);
  });

  it("writes them back in the same form", () => {
    expect([0, 45, 60, 90].map(formatDuration)).toEqual(["0m", "45m", "1h", "1h 30m"]);
    expect(parseDuration(formatDuration(135))).toBe(135);
  });
});

describe("dates", () => {
  it("starts weeks on Monday", () => {
    expect(startOfWeek("2026-12-22")).toBe("2026-12-21");
    expect(startOfWeek("2026-12-27")).toBe("2026-12-21");
    expect(weekDays("2026-12-28").at(-1)).toBe("2027-01-03");
  });

  it("crosses months, years and leap days", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("covers a month in six weeks", () => {
    const grid = monthGrid("2026-12");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-11-30");
    expect(grid).toContain("2026-12-31");
  });

  it("rejects days that don't exist", () => {
    expect(isDay("2026-02-28")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-2-3")).toBe(false);
  });

  it("describes how long ago something was", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(timeAgo("2026-12-22T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-22T11:15:00Z", now)).toBe("45 min ago");
    expect(timeAgo("2026-12-21T11:00:00Z", now)).toBe("yesterday");
  });
});

describe("roles", () => {
  it("lets admins manage members and viewers only", () => {
    expect(canAssignRole("admin", "viewer", "member")).toBe(true);
    expect(canAssignRole("admin", "member", "admin")).toBe(false);
    expect(canAssignRole("admin", "owner", "member")).toBe(false);
    expect(canAssignRole("owner", "owner", "viewer")).toBe(true);
    expect(canAssignRole("member", null, "viewer")).toBe(false);
  });
});

describe("safeNext", () => {
  it.each([
    ["/projects/1?task=2", "/projects/1?task=2"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["/\t/evil.example", "/dashboard"],
    [null, "/dashboard"],
  ])("turns %j into %j", (input, output) => {
    expect(safeNext(input)).toBe(output);
  });
});

describe("csv", () => {
  it("quotes text and defuses formulas", () => {
    expect(toCsv([["a,b", 'say "hi"', "=1+1", 2.5]])).toBe('"a,b","say ""hi""",\'=1+1,2.5\r\n');
  });
});

describe("rate limit", () => {
  it("blocks after the limit and opens again later", () => {
    expect([1, 2, 3].map(() => hit("k", 2, 1000, 0))).toEqual([true, true, false]);
    expect(hit("k", 2, 1000, 1001)).toBe(true);
  });
});
