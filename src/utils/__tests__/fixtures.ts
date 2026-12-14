import { makeClass } from "../../test/factories";
import type { TimetableClass } from "../../types/timetable";

/** Student 1 from database/seed.postgres.sql (2026/2027 Semester 1). */
export function student1Week(): TimetableClass[] {
  const c = (courseCode: string, day: TimetableClass["day"], startTime: string, endTime: string, room: string) =>
    makeClass({ courseCode, courseName: courseCode, day, startTime, endTime, room, lecturerIds: [`L-${courseCode}`] });
  return [
    c("SECR2043", "monday", "09:00", "11:00", "BK1"),
    c("SECJ2203", "monday", "14:00", "15:00", "BK2"),
    c("SECD2523", "tuesday", "08:00", "10:00", "BK3"),
    c("SECV2113", "tuesday", "13:00", "15:00", "BK2"),
    c("SECD2523", "tuesday", "16:00", "17:00", "MPK1"),
    c("SECV3104", "wednesday", "10:00", "12:00", "DAL"),
    c("SECI2143", "thursday", "08:00", "10:00", "BK5"),
    c("SECR2043", "thursday", "11:00", "12:00", "BT1"),
    c("SECJ2013", "thursday", "14:00", "16:00", "BK1"),
  ];
}
