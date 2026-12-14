/**
 * :SPA Controller calculations for UC04 (workload), UC05 (free time) and UC06 (clashes).
 * Method names follow the SRS sequence diagrams (Figures 5.1-5.8).
 */
import type { TimetableClash, TimetableClass } from "../types/timetable";
import {
  calculateDailyWorkload,
  calculateFreeTimeGaps,
  findBusiestDays,
  getCourseDistribution,
  getFreeTimeSummary,
  getLecturerLoad,
  type DailyWorkload,
  type FreeTimeGap,
  type LecturerLoad,
} from "../utils/analytics";
import { detectClashes, timeToMinutes, WEEKDAYS } from "../utils/timetable";

export { calculateFreeTimeGaps, detectClashes };

const SHORT_DAY: Record<string, string> = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri" };

export type TimetableAnalysis = {
  totalClasses: number;
  totalCourses: number;
  contactMinutes: number;
  contactHours: number;
  daily: DailyWorkload[];
  /** Days with the most contact time; several when tied. */
  busiestDays: DailyWorkload[];
  /** e.g. "Wed" or "Tue & Thu"; "None" when there are no classes. */
  busiestLabel: string;
  lightestDays: DailyWorkload[];
  freeDays: number;
  courseDistribution: { name: string; count: number }[];
  gaps: FreeTimeGap[];
  freeTime: { totalGaps: number; totalMinutes: number; averageMinutes: number; longestGap: FreeTimeGap | null };
  /** Weekdays with fewer than two classes, which cannot have a gap between classes (UC05). */
  daysWithoutGaps: string[];
};

/** UC04 + UC05: everything the analytics screen shows, from one list of slots. */
export function analyzeTimetable(slots: TimetableClass[]): TimetableAnalysis {
  const unique = [...new Map(slots.map((s) => [s.id, s])).values()];
  const daily = calculateDailyWorkload(unique);
  const busiest = findBusiestDays(daily);
  const busiestDays = busiest.minutes > 0 ? busiest.days : [];
  const active = daily.filter((d) => d.classCount > 0);
  const lightestMinutes = active.length ? Math.min(...active.map((d) => d.minutes)) : 0;
  const gaps = calculateFreeTimeGaps(unique);
  const summary = getFreeTimeSummary(gaps);
  const contactMinutes = daily.reduce((sum, d) => sum + d.minutes, 0);
  return {
    totalClasses: unique.length,
    totalCourses: new Set(unique.map((s) => s.courseCode)).size,
    contactMinutes,
    contactHours: contactMinutes / 60,
    daily,
    busiestDays,
    busiestLabel: busiestDays.length ? busiestDays.map((d) => SHORT_DAY[d.day]).join(" & ") : "None",
    lightestDays: active.filter((d) => d.minutes === lightestMinutes),
    freeDays: daily.filter((d) => d.classCount === 0).length,
    courseDistribution: getCourseDistribution(unique),
    gaps,
    freeTime: {
      totalGaps: gaps.length,
      totalMinutes: summary.totalMinutes,
      averageMinutes: summary.averageMinutes,
      longestGap: summary.longestGap,
    },
    daysWithoutGaps: daily.filter((d) => d.classCount < 2).map((d) => d.label),
  };
}

/** "2-hour overlap on Wednesday", "30-minute overlap on Monday". */
export function describeOverlap(clash: TimetableClash): string {
  const minutes = timeToMinutes(clash.overlapEnd) - timeToMinutes(clash.overlapStart);
  const day = WEEKDAYS.find((d) => d.id === clash.day)?.label ?? clash.day;
  const length =
    minutes % 60 === 0
      ? `${minutes / 60}-hour`
      : minutes > 60
        ? `${Math.floor(minutes / 60)}-hour ${minutes % 60}-minute`
        : `${minutes}-minute`;
  return `${length} overlap on ${day}`;
}

export type FacultyClashReport = {
  roomDoubleBookings: TimetableClash[];
  lecturerClashes: TimetableClash[];
  /** Every faculty clash, including other shared resources (same section). */
  all: TimetableClash[];
};

/** UC06 for the Administrator: faculty-wide conflicts grouped by cause (Figure 5.7). */
export function scanFacultyClashes(slots: TimetableClass[]): FacultyClashReport {
  const all = detectClashes(slots, "faculty");
  return {
    roomDoubleBookings: all.filter((c) => c.reasons.includes("room")),
    lecturerClashes: all.filter((c) => c.reasons.includes("lecturer")),
    all,
  };
}

/** UC04 for the Administrator: teaching load per lecturer (Figure 5.8). */
export function calculateLecturerWorkload(slots: TimetableClass[]): (LecturerLoad & { sections: number })[] {
  const loads = getLecturerLoad(slots);
  return loads.map((load) => ({
    ...load,
    sections: new Set(
      slots
        .filter((s) => s.lecturerIds?.includes(load.id))
        .map((s) => s.sectionId ?? `${s.courseCode}-${s.studentGroups?.join(",")}`),
    ).size,
  }));
}
