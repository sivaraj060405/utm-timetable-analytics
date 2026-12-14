import type { TimetableClass, UserRole } from "../types/timetable";
import { formatTime, WEEKDAYS } from "./timetable";

export function normalizeSearch(value: string) {
  return value.trim().replace(/\s+/g, "").toLocaleLowerCase();
}

/**
 * True when the query matches the values. A query matches if, with spaces
 * removed, it appears inside one value ("secr 2043" finds "SECR2043"), or if
 * every space-separated word appears in at least one value ("monday secr").
 * An empty query matches everything.
 */
export function matchesSearch(rawQuery: string, values: Array<string | undefined>) {
  const compactQuery = normalizeSearch(rawQuery);
  if (!compactQuery) return true;

  const normalizedValues = values.map((value) => normalizeSearch(value ?? "")).filter(Boolean);
  if (normalizedValues.some((value) => value.includes(compactQuery))) return true;

  const tokens = rawQuery.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (
    tokens.length > 1 &&
    tokens.every((token) => normalizedValues.some((value) => value.includes(token)))
  );
}

function timeValues(record: TimetableClass) {
  return [
    record.startTime,
    record.endTime,
    formatTime(record.startTime),
    formatTime(record.endTime),
  ];
}

function groupValues(record: TimetableClass) {
  const groups = record.studentGroups ?? [];
  return [...groups, ...groups.map((group) => `Group ${group}`)];
}

/**
 * Searches only fields the role is allowed to see. Students search their own
 * classes by course, room, day, time and lecturer; lecturers add their student
 * groups; administrators can also search lecturer IDs.
 */
export function searchTimetable(records: TimetableClass[], rawQuery: string, role: UserRole) {
  if (!normalizeSearch(rawQuery)) return records;

  return records.filter((record) => {
    const day = WEEKDAYS.find((item) => item.id === record.day)?.label;
    const common = [
      record.courseCode,
      record.courseName,
      record.classType,
      record.room,
      day,
      ...timeValues(record),
    ];
    if (role === "student") return matchesSearch(rawQuery, [...common, record.lecturer]);
    if (role === "lecturer") return matchesSearch(rawQuery, [...common, ...groupValues(record)]);
    return matchesSearch(rawQuery, [
      ...common,
      record.lecturer,
      ...(record.lecturers ?? []).map((lecturer) => lecturer.name),
      ...(record.lecturerIds ?? []),
      ...groupValues(record),
    ]);
  });
}
