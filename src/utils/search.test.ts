import { describe, expect, it } from "vitest";
import { makeClass } from "../test/factories";
import { matchesSearch, searchTimetable } from "./search";

describe("matchesSearch", () => {
  it("matches everything for an empty query", () => {
    expect(matchesSearch("   ", ["anything"])).toBe(true);
  });

  it("ignores case and spaces inside a value", () => {
    expect(matchesSearch("secr 2043", ["SECR2043"])).toBe(true);
  });

  it("requires every word of a multi-word query to match some value", () => {
    expect(matchesSearch("monday secr", ["SECR2043", "Monday"])).toBe(true);
    expect(matchesSearch("friday secr", ["SECR2043", "Monday"])).toBe(false);
  });

  it("ignores missing values", () => {
    expect(matchesSearch("room", [undefined, ""])).toBe(false);
  });
});

describe("searchTimetable", () => {
  const record = makeClass({
    courseCode: "SECR2043",
    courseName: "Operating Systems",
    classType: "Lecture",
    day: "monday",
    startTime: "09:00",
    endTime: "11:00",
    room: "N28A-03-05",
    lecturer: "Dr. Nur Aisyah",
    lecturerIds: ["L001"],
    lecturers: [{ id: "L001", name: "Dr. Nur Aisyah" }],
    studentGroups: ["01"],
  });
  const other = makeClass({
    courseCode: "SEJC2203",
    day: "friday",
    startTime: "14:00",
    endTime: "16:00",
  });

  it("finds records by course, room, day, type and time for every role", () => {
    for (const role of ["student", "lecturer", "admin"] as const) {
      expect(searchTimetable([record, other], "operating", role)).toEqual([record]);
      expect(searchTimetable([record, other], "n28a", role)).toEqual([record]);
      expect(searchTimetable([record, other], "Monday", role)).toEqual([record]);
      expect(searchTimetable([record, other], "lecture", role)).toEqual([record]);
      expect(searchTimetable([record, other], "9:00 am", role)).toEqual([record]);
    }
  });

  it("lets students search by lecturer but not by group", () => {
    expect(searchTimetable([record], "aisyah", "student")).toEqual([record]);
    expect(searchTimetable([record], "group 01", "student")).toEqual([]);
  });

  it("lets lecturers search by their student groups", () => {
    expect(searchTimetable([record], "group 01", "lecturer")).toEqual([record]);
  });

  it("lets administrators search by lecturer name and staff ID", () => {
    expect(searchTimetable([record], "aisyah", "admin")).toEqual([record]);
    expect(searchTimetable([record], "l001", "admin")).toEqual([record]);
  });

  it("returns all records for an empty query", () => {
    expect(searchTimetable([record, other], "", "admin")).toEqual([record, other]);
  });
});
