export type UserRole = "student" | "lecturer" | "admin";

export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday";

export type ClassType = "Lecture" | "Tutorial" | "Laboratory";

export type TimetableClass = {
  id: string;
  day: Weekday;
  courseCode: string;
  courseName: string;
  /** COURSE_SECTION fields from the API (missing values are shown as "Not available"). */
  sectionId?: string;
  sectionNumber?: string;
  creditHours?: number | null;
  enrolledCount?: number | null;
  roomName?: string | null;
  buildingBlock?: string | null;
  classType?: ClassType;
  startTime: string;
  endTime: string;
  room?: string;
  lecturer?: string;
  lecturerIds?: string[];
  lecturers?: Array<{ id: string; name: string }>;
  studentGroups?: string[];
  studentIds?: string[];
  color: "blue" | "teal" | "violet" | "amber";
};

export type AuthenticatedPrincipal = {
  /** USER.user_id */
  id: string;
  /** USER.matric_or_staff_no, the ID typed at sign-in */
  utmId: string;
  displayName: string;
  email?: string;
  role: UserRole;
};

/** Why two faculty sessions conflict. */
export type ClashReason = "room" | "lecturer" | "section" | "student";

export type TimetableClash = {
  id: string;
  day: Weekday;
  first: TimetableClass;
  second: TimetableClass;
  overlapStart: string;
  overlapEnd: string;
  /** Resources both sessions share. Empty for a personal overlap with no shared resource. */
  reasons: ClashReason[];
};

export type SemesterOption = {
  /** e.g. "2026/2027-1" */
  id: string;
  session: string;
  semester: number;
  label: string;
  /** Set by the server for TTMS accounts: open this term first. */
  isDefault?: boolean;
};
