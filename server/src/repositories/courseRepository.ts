import type { SqlClient } from "../db/client.js";

export interface CourseInput {
  courseCode: string;
  courseName: string;
  creditHours: number;
}

export class CourseRepository {
  constructor(private readonly db: SqlClient) {}

  /** Caches the course catalogue fetched from TTMS (hybrid and ttms modes). */
  async upsertMany(courses: CourseInput[]): Promise<void> {
    for (const c of courses) {
      await this.db.execute(
        `INSERT INTO COURSE (course_code, course_name, credit_hours, faculty_code)
         VALUES ($1, $2, $3, 'FC')
         ON CONFLICT (course_code) DO UPDATE SET course_name = EXCLUDED.course_name`,
        [c.courseCode.slice(0, 10), c.courseName.slice(0, 100), c.creditHours],
      );
    }
  }
}

/** UTM course codes end in the credit value, e.g. SECJ2203 is 3 credits and SECV3104 is 4. */
export function creditHoursFromCode(courseCode: string): number {
  const last = Number(courseCode.trim().slice(-1));
  return Number.isInteger(last) && last > 0 ? last : 0;
}
