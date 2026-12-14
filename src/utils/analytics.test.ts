import { describe, expect, it } from "vitest";
import { makeClass } from "../test/factories";
import {
  calculateDailyWorkload,
  calculateFreeTimeGaps,
  findBusiestDays,
  formatDuration,
  getCourseDistribution,
  getFreeTimeSummary,
  getLecturerLoad,
} from "./analytics";

describe("calculateDailyWorkload / findBusiestDays", () => {
  const classes = [
    makeClass({ day: "monday", startTime: "09:00", endTime: "11:00" }),
    makeClass({ day: "monday", startTime: "14:00", endTime: "15:00" }),
    makeClass({ day: "wednesday", startTime: "08:00", endTime: "11:00" }),
  ];

  it("returns all five weekdays with class counts and minutes", () => {
    const workload = calculateDailyWorkload(classes);
    expect(workload.map((day) => [day.day, day.classCount, day.minutes])).toEqual([
      ["monday", 2, 180],
      ["tuesday", 0, 0],
      ["wednesday", 1, 180],
      ["thursday", 0, 0],
      ["friday", 0, 0],
    ]);
  });

  it("reports ties for the busiest day", () => {
    const busiest = findBusiestDays(calculateDailyWorkload(classes));
    expect(busiest.minutes).toBe(180);
    expect(busiest.days.map((day) => day.day)).toEqual(["monday", "wednesday"]);
  });
});

describe("free-time gaps", () => {
  it("finds only positive gaps between consecutive classes on the same day", () => {
    const gaps = calculateFreeTimeGaps([
      makeClass({ day: "monday", startTime: "14:00", endTime: "16:00" }),
      makeClass({ day: "monday", startTime: "08:00", endTime: "10:00" }),
      makeClass({ day: "monday", startTime: "10:00", endTime: "11:00" }),
      makeClass({ day: "tuesday", startTime: "09:00", endTime: "10:00" }),
    ]);
    expect(gaps.map((gap) => [gap.day, gap.startTime, gap.endTime, gap.minutes])).toEqual([
      ["monday", "11:00", "14:00", 180],
    ]);
  });

  it("summarises total, average and longest gap", () => {
    const gaps = calculateFreeTimeGaps([
      makeClass({ day: "monday", startTime: "08:00", endTime: "09:00" }),
      makeClass({ day: "monday", startTime: "10:00", endTime: "11:00" }),
      makeClass({ day: "friday", startTime: "08:00", endTime: "09:00" }),
      makeClass({ day: "friday", startTime: "11:30", endTime: "12:00" }),
    ]);
    const summary = getFreeTimeSummary(gaps);
    expect(summary.totalMinutes).toBe(210);
    expect(summary.averageMinutes).toBe(105);
    expect(summary.longestGap?.day).toBe("friday");
  });

  it("returns an empty summary when there are no gaps", () => {
    expect(getFreeTimeSummary([])).toEqual({
      totalMinutes: 0,
      averageMinutes: 0,
      longestGap: null,
    });
  });
});

describe("getCourseDistribution", () => {
  it("counts sessions per course, most frequent first", () => {
    const distribution = getCourseDistribution([
      makeClass({ courseCode: "A", courseName: "Alpha" }),
      makeClass({ courseCode: "B", courseName: "Beta" }),
      makeClass({ courseCode: "B", courseName: "Beta" }),
    ]);
    expect(distribution).toEqual([
      { name: "B · Beta", count: 2 },
      { name: "A · Alpha", count: 1 },
    ]);
  });
});

describe("getLecturerLoad", () => {
  it("counts co-taught sessions for each lecturer and sorts by load", () => {
    const load = getLecturerLoad([
      makeClass({
        courseCode: "A",
        startTime: "09:00",
        endTime: "11:00",
        lecturers: [
          { id: "L1", name: "Lecturer One" },
          { id: "L2", name: "Lecturer Two" },
        ],
      }),
      makeClass({
        courseCode: "B",
        startTime: "14:00",
        endTime: "15:00",
        lecturers: [{ id: "L2", name: "Lecturer Two" }],
      }),
      makeClass({ courseCode: "C" }),
    ]);
    expect(load).toEqual([
      { id: "L2", name: "Lecturer Two", sessions: 2, minutes: 180, courses: ["A", "B"] },
      { id: "L1", name: "Lecturer One", sessions: 1, minutes: 120, courses: ["A"] },
    ]);
  });

  it("falls back to lecturer IDs when names are not provided", () => {
    expect(getLecturerLoad([makeClass({ lecturerIds: ["L9"] })])[0].name).toBe("L9");
  });
});

describe("formatDuration", () => {
  it("formats minutes as hours and minutes", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(120)).toBe("2h");
    expect(formatDuration(135)).toBe("2h 15m");
  });
});
