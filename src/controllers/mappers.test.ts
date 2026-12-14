import { describe, expect, it } from "vitest";
import type { TimetableEntry } from "../types/api";
import { NOT_AVAILABLE, semesterId, termFromSemesterId, toRooms, toTimetableClasses } from "./mappers";
import { validateNonEmptyFields } from "./authController";
import { currentTermId, defaultSemesterId } from "./dataController";

const entry = (overrides: Partial<TimetableEntry> = {}): TimetableEntry => ({
  slotId: "SL-1",
  sectionId: "SECV3104-261-01",
  courseCode: "SECV3104",
  courseName: "Application Development",
  creditHours: 4,
  sectionNumber: "01",
  academicSession: "2026/2027",
  semester: 1,
  enrolledCount: 52,
  lecturerId: "LEC001",
  lecturerName: "Dr. Nur Aisyah binti Ahmad",
  roomCode: "DAL",
  roomName: "Data Analytics Laboratory",
  buildingBlock: "N28",
  roomType: "Lab",
  capacity: 40,
  dayOfWeek: "Wed",
  startTime: "10:00",
  endTime: "12:00",
  durationHours: 2,
  classType: "LAB",
  ...overrides,
});

describe("toTimetableClasses", () => {
  it("maps API slots to timetable classes", () => {
    const { classes, skipped } = toTimetableClasses([entry()]);
    expect(skipped).toEqual([]);
    expect(classes[0]).toMatchObject({
      id: "SL-1",
      day: "wednesday",
      courseCode: "SECV3104",
      classType: "Laboratory",
      room: "DAL",
      sectionNumber: "01",
      creditHours: 4,
      enrolledCount: 52,
      lecturerIds: ["LEC001"],
    });
  });

  it("shows Not available for a missing course name", () => {
    const { classes } = toTimetableClasses([entry({ courseName: null })]);
    expect(classes[0].courseName).toBe(NOT_AVAILABLE);
  });

  it("sets aside slots with a missing day or time instead of guessing", () => {
    const { classes, skipped } = toTimetableClasses([entry({ dayOfWeek: null }), entry({ startTime: null }), entry()]);
    expect(classes).toHaveLength(1);
    expect(skipped).toHaveLength(2);
  });
});

describe("rooms and semesters", () => {
  it("marks rooms without schedule records as unknown", () => {
    const rooms = toRooms(
      [
        { roomCode: "BK1", roomName: "Bilik Kuliah 1", buildingBlock: "N28", roomType: "Lecture Room", capacity: 168 },
        { roomCode: "UXLAB", roomName: "UX Laboratory", buildingBlock: "N28A", roomType: "Lab", capacity: null },
      ],
      ["BK1"],
    );
    expect(rooms.map((r) => [r.id, r.scheduleKnown, r.type])).toEqual([
      ["BK1", true, "Lecture Room"],
      ["UXLAB", false, "Laboratory"],
    ]);
  });

  it("round-trips semester ids", () => {
    expect(termFromSemesterId(semesterId("2026/2027", 2))).toEqual({ academicSession: "2026/2027", semester: 2 });
    expect(termFromSemesterId("bad")).toBeNull();
  });

  it("chooses the semester running today", () => {
    expect(currentTermId(new Date("2026-12-14"))).toBe("2026/2027-1");
    expect(currentTermId(new Date("2027-01-20"))).toBe("2026/2027-1");
    expect(currentTermId(new Date("2027-04-01"))).toBe("2026/2027-2");
    const options = [
      { id: "2026/2027-2", session: "2026/2027", semester: 2, label: "S2" },
      { id: "2026/2027-1", session: "2026/2027", semester: 1, label: "S1" },
    ];
    expect(defaultSemesterId(options, new Date("2026-12-14"))).toBe("2026/2027-1");
    expect(defaultSemesterId(options, new Date("2030-12-14"))).toBe("2026/2027-2");
  });
});

describe("validateNonEmptyFields (UC01)", () => {
  it("requires both the UTM ID and the password", () => {
    expect(validateNonEmptyFields("", "")).toEqual({ identifier: "Enter your UTM ID.", password: "Enter your password." });
    expect(validateNonEmptyFields("  ", "x")).toEqual({ identifier: "Enter your UTM ID." });
    expect(validateNonEmptyFields("A24CS0001", "Student@2026")).toEqual({});
  });
});
