import { describe, expect, it } from "vitest";
import { analyzeTimetable, calculateFreeTimeGaps } from "../../controllers/timetableController";
import { makeClass } from "../../test/factories";
import { student1Week } from "./fixtures";

describe("calculateFreeTimeGaps (UC05)", () => {
  it("finds every gap between consecutive classes on the same day", () => {
    const gaps = calculateFreeTimeGaps(student1Week());
    expect(gaps.map((g) => [g.day, g.startTime, g.endTime, g.minutes])).toEqual([
      ["monday", "11:00", "14:00", 180],
      ["tuesday", "10:00", "13:00", 180],
      ["tuesday", "15:00", "16:00", 60],
      ["thursday", "10:00", "11:00", 60],
      ["thursday", "12:00", "14:00", 120],
    ]);
  });

  it("gives the total, average and longest break", () => {
    const { freeTime } = analyzeTimetable(student1Week());
    expect(freeTime.totalGaps).toBe(5);
    expect(freeTime.totalMinutes).toBe(600);
    expect(freeTime.averageMinutes).toBe(120);
    expect(freeTime.longestGap?.minutes).toBe(180);
    expect(freeTime.longestGap?.day).toBe("monday");
  });

  it("skips days with a single class", () => {
    const gaps = calculateFreeTimeGaps([makeClass({ day: "friday", startTime: "09:00", endTime: "11:00" })]);
    expect(gaps).toEqual([]);
    expect(analyzeTimetable(student1Week()).daysWithoutGaps).toEqual(["Wednesday", "Friday"]);
  });

  it("sorts classes by start time before measuring gaps", () => {
    const gaps = calculateFreeTimeGaps([
      makeClass({ day: "monday", startTime: "14:00", endTime: "15:00" }),
      makeClass({ day: "monday", startTime: "08:00", endTime: "10:00" }),
    ]);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].minutes).toBe(240);
  });
});
