import { describe, expect, it } from "vitest";
import { analyzeTimetable } from "../../controllers/timetableController";
import { makeClass } from "../../test/factories";
import { student1Week } from "./fixtures";

describe("analyzeTimetable (UC04)", () => {
  it("adds up classes and contact hours", () => {
    const result = analyzeTimetable(student1Week());
    expect(result.totalClasses).toBe(9);
    expect(result.contactHours).toBe(15);
    expect(result.totalCourses).toBe(7);
    expect(result.freeDays).toBe(1);
  });

  it("names a single busiest day", () => {
    const result = analyzeTimetable([
      makeClass({ day: "wednesday", startTime: "08:00", endTime: "13:00" }),
      makeClass({ day: "monday", startTime: "09:00", endTime: "10:00" }),
    ]);
    expect(result.busiestLabel).toBe("Wed");
    expect(result.busiestDays).toHaveLength(1);
  });

  it("reports tied busiest days as \"Tue & Thu\"", () => {
    const result = analyzeTimetable(student1Week());
    expect(result.busiestLabel).toBe("Tue & Thu");
    expect(result.busiestDays.map((d) => d.minutes)).toEqual([300, 300]);
  });

  it("returns zeros for an empty schedule", () => {
    const result = analyzeTimetable([]);
    expect(result.totalClasses).toBe(0);
    expect(result.contactHours).toBe(0);
    expect(result.busiestLabel).toBe("None");
    expect(result.gaps).toEqual([]);
    expect(result.freeDays).toBe(5);
  });

  it("counts the course distribution per course", () => {
    const result = analyzeTimetable(student1Week());
    const secd = result.courseDistribution.find((c) => c.name.startsWith("SECD2523"));
    expect(secd?.count).toBe(2);
  });
});
