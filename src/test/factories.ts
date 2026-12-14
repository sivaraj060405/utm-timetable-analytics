import type { TimetableClass } from "../types/timetable";

let counter = 0;

/** Builds a timetable record for tests; only the fields a test cares about need to be given. */
export function makeClass(overrides: Partial<TimetableClass> = {}): TimetableClass {
  counter += 1;
  return {
    id: `class-${counter}`,
    day: "monday",
    courseCode: `TEST${counter}`,
    courseName: `Test Course ${counter}`,
    startTime: "09:00",
    endTime: "11:00",
    color: "blue",
    ...overrides,
  };
}
