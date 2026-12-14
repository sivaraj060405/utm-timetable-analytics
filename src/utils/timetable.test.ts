import { describe, expect, it } from "vitest";
import { makeClass } from "../test/factories";
import {
  detectClashes,
  formatTime,
  getSharedResources,
  getSummary,
  timeToMinutes,
} from "./timetable";

describe("timeToMinutes / formatTime", () => {
  it("converts 24-hour times to minutes after midnight", () => {
    expect(timeToMinutes("00:00")).toBe(0);
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("23:59")).toBe(1439);
  });

  it("formats 12-hour times including noon and midnight", () => {
    expect(formatTime("00:05")).toBe("12:05 AM");
    expect(formatTime("09:00")).toBe("9:00 AM");
    expect(formatTime("12:00")).toBe("12:00 PM");
    expect(formatTime("16:30")).toBe("4:30 PM");
  });
});

describe("detectClashes – personal and teaching timetables", () => {
  it("reports partially overlapping classes with the exact overlap window", () => {
    const first = makeClass({ startTime: "09:00", endTime: "11:00" });
    const second = makeClass({ startTime: "10:00", endTime: "12:00" });
    const [clash, ...rest] = detectClashes([second, first]);
    expect(rest).toHaveLength(0);
    expect(clash.first.id).toBe(first.id);
    expect(clash.second.id).toBe(second.id);
    expect(clash.overlapStart).toBe("10:00");
    expect(clash.overlapEnd).toBe("11:00");
  });

  it("does not treat back-to-back classes as a clash", () => {
    const classes = [
      makeClass({ startTime: "09:00", endTime: "11:00" }),
      makeClass({ startTime: "11:00", endTime: "13:00" }),
    ];
    expect(detectClashes(classes)).toEqual([]);
  });

  it("reports identical time ranges", () => {
    const classes = [makeClass(), makeClass()];
    const [clash] = detectClashes(classes);
    expect(clash.overlapStart).toBe("09:00");
    expect(clash.overlapEnd).toBe("11:00");
  });

  it("reports a class contained inside another", () => {
    const outer = makeClass({ startTime: "08:00", endTime: "13:00" });
    const inner = makeClass({ startTime: "10:00", endTime: "11:00" });
    const [clash] = detectClashes([outer, inner]);
    expect(clash.overlapStart).toBe("10:00");
    expect(clash.overlapEnd).toBe("11:00");
  });

  it("ignores overlapping times on different days", () => {
    const classes = [makeClass({ day: "monday" }), makeClass({ day: "tuesday" })];
    expect(detectClashes(classes)).toEqual([]);
  });

  it("reports every pair when three classes overlap", () => {
    const classes = [
      makeClass({ startTime: "09:00", endTime: "12:00" }),
      makeClass({ startTime: "10:00", endTime: "11:00" }),
      makeClass({ startTime: "10:30", endTime: "11:30" }),
    ];
    expect(detectClashes(classes)).toHaveLength(3);
  });

  it("treats every overlap as a clash in a teaching timetable", () => {
    const classes = [makeClass({ room: "A" }), makeClass({ room: "B" })];
    expect(detectClashes(classes, "teaching")).toHaveLength(1);
  });
});

describe("detectClashes – faculty timetable", () => {
  it("does not flag the same group number in different courses", () => {
    const classes = [
      makeClass({ courseCode: "SECR2043", studentGroups: ["01"], room: "A", lecturerIds: ["L1"] }),
      makeClass({ courseCode: "SEJC2203", studentGroups: ["01"], room: "B", lecturerIds: ["L2"] }),
    ];
    expect(detectClashes(classes, "faculty")).toEqual([]);
  });

  it("flags the same group of the same course", () => {
    const classes = [
      makeClass({ courseCode: "SECR2043", studentGroups: ["01", "02"], room: "A" }),
      makeClass({ courseCode: "secr2043", studentGroups: ["02"], room: "B" }),
    ];
    const [clash] = detectClashes(classes, "faculty");
    expect(clash.reasons).toEqual(["section"]);
  });

  it("does not flag different groups of the same course with no shared resource", () => {
    const classes = [
      makeClass({ courseCode: "SECR2043", studentGroups: ["01"], room: "A", lecturerIds: ["L1"] }),
      makeClass({ courseCode: "SECR2043", studentGroups: ["02"], room: "B", lecturerIds: ["L2"] }),
    ];
    expect(detectClashes(classes, "faculty")).toEqual([]);
  });

  it("flags a shared room (case-insensitive)", () => {
    const classes = [makeClass({ room: "N28-105-01" }), makeClass({ room: "n28-105-01 " })];
    expect(detectClashes(classes, "faculty")[0].reasons).toEqual(["room"]);
  });

  it("flags a shared lecturer, including co-taught sessions", () => {
    const classes = [
      makeClass({ lecturerIds: ["L1", "L2"], room: "A" }),
      makeClass({ lecturerIds: ["L2"], room: "B" }),
    ];
    expect(detectClashes(classes, "faculty")[0].reasons).toEqual(["lecturer"]);
  });

  it("flags a student enrolled in both sessions", () => {
    const classes = [
      makeClass({ studentIds: ["A1", "A2"], room: "A" }),
      makeClass({ studentIds: ["A2"], room: "B" }),
    ];
    expect(detectClashes(classes, "faculty")[0].reasons).toEqual(["student"]);
  });

  it("lists every shared resource", () => {
    const shared = { room: "A", lecturerIds: ["L1"], courseCode: "X1", studentGroups: ["01"] };
    expect(getSharedResources(makeClass(shared), makeClass(shared))).toEqual([
      "room",
      "lecturer",
      "section",
    ]);
  });

  it("does not flag shared resources that do not overlap in time", () => {
    const classes = [
      makeClass({ room: "A", startTime: "08:00", endTime: "10:00" }),
      makeClass({ room: "A", startTime: "10:00", endTime: "12:00" }),
    ];
    expect(detectClashes(classes, "faculty")).toEqual([]);
  });
});

describe("getSummary", () => {
  it("counts courses, classes, contact hours and free weekdays", () => {
    const summary = getSummary([
      makeClass({ courseCode: "A", day: "monday", startTime: "09:00", endTime: "11:00" }),
      makeClass({ courseCode: "A", day: "tuesday", startTime: "14:00", endTime: "15:30" }),
      makeClass({ courseCode: "B", day: "tuesday", startTime: "08:00", endTime: "09:00" }),
    ]);
    expect(summary).toEqual({ courses: 2, classes: 3, contactHours: 4.5, freeDays: 3 });
  });

  it("handles an empty timetable", () => {
    expect(getSummary([])).toEqual({ courses: 0, classes: 0, contactHours: 0, freeDays: 5 });
  });

  it("never counts an inverted time range as negative time", () => {
    expect(getSummary([makeClass({ startTime: "11:00", endTime: "09:00" })]).contactHours).toBe(0);
  });
});
