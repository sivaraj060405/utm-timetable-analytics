import type { ClashReason, TimetableClass, TimetableClash, Weekday } from "../types/timetable";

export const WEEKDAYS: { id: Weekday; short: string; label: string }[] = [
  { id: "monday", short: "MON", label: "Monday" },
  { id: "tuesday", short: "TUE", label: "Tuesday" },
  { id: "wednesday", short: "WED", label: "Wednesday" },
  { id: "thursday", short: "THU", label: "Thursday" },
  { id: "friday", short: "FRI", label: "Friday" },
];

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${String(minutes).padStart(2, "0")} ${period}`;
}

function intersects(first: string[] | undefined, second: string[] | undefined) {
  return (first ?? []).some((value) => second?.includes(value));
}

/**
 * Reasons two overlapping faculty sessions genuinely conflict. A group number is
 * only meaningful inside its course: group "01" of SECR2043 and group "01" of
 * SEJC2203 are different sections with different students, so a shared group only
 * counts when the course code is the same.
 */
export function getSharedResources(first: TimetableClass, second: TimetableClass): ClashReason[] {
  const reasons: ClashReason[] = [];
  if (first.room && second.room && normaliseCode(first.room) === normaliseCode(second.room)) {
    reasons.push("room");
  }
  if (intersects(first.lecturerIds, second.lecturerIds)) reasons.push("lecturer");
  if (
    normaliseCode(first.courseCode) === normaliseCode(second.courseCode) &&
    intersects(first.studentGroups, second.studentGroups)
  ) {
    reasons.push("section");
  }
  if (intersects(first.studentIds, second.studentIds)) reasons.push("student");
  return reasons;
}

function normaliseCode(value: string) {
  return value.trim().toUpperCase();
}

export function detectClashes(
  classes: TimetableClass[],
  scope: "personal" | "teaching" | "faculty" = "personal",
): TimetableClash[] {
  const clashes: TimetableClash[] = [];

  WEEKDAYS.forEach(({ id: day }) => {
    const dayClasses = classes
      .filter((item) => item.day === day)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

    for (let firstIndex = 0; firstIndex < dayClasses.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < dayClasses.length; secondIndex += 1) {
        const first = dayClasses[firstIndex];
        const second = dayClasses[secondIndex];
        const firstStart = timeToMinutes(first.startTime);
        const firstEnd = timeToMinutes(first.endTime);
        const secondStart = timeToMinutes(second.startTime);
        const secondEnd = timeToMinutes(second.endTime);

        // Back-to-back sessions (one ends exactly when the next starts) do not overlap.
        const overlaps = firstStart < secondEnd && secondStart < firstEnd;
        if (!overlaps) continue;

        // In a personal or teaching timetable every record belongs to the same
        // person, so any overlap is a clash. Faculty-wide, two sessions only clash
        // when they compete for the same room, lecturer, course section or student.
        const reasons = getSharedResources(first, second);
        if (scope === "faculty" && reasons.length === 0) continue;

        clashes.push({
          id: `${first.id}-${second.id}`,
          day,
          first,
          second,
          overlapStart: firstStart > secondStart ? first.startTime : second.startTime,
          overlapEnd: firstEnd < secondEnd ? first.endTime : second.endTime,
          reasons,
        });
      }
    }
  });

  return clashes;
}

export function getSummary(classes: TimetableClass[]) {
  const totalMinutes = classes.reduce(
    (sum, item) => sum + Math.max(0, timeToMinutes(item.endTime) - timeToMinutes(item.startTime)),
    0,
  );
  const activeDays = new Set(classes.map((item) => item.day)).size;

  return {
    courses: new Set(classes.map((item) => item.courseCode)).size,
    classes: classes.length,
    contactHours: totalMinutes / 60,
    freeDays: WEEKDAYS.length - activeDays,
  };
}
