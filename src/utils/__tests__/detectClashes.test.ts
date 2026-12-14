import { describe, expect, it } from "vitest";
import { describeOverlap, detectClashes, scanFacultyClashes } from "../../controllers/timetableController";
import { makeClass } from "../../test/factories";
import { student1Week } from "./fixtures";

describe("detectClashes (UC06)", () => {
  it("finds the 2-hour Wednesday clash of Student 2", () => {
    const classes = [
      makeClass({ courseCode: "SECV3104", day: "wednesday", startTime: "10:00", endTime: "12:00", room: "DAL" }),
      makeClass({ courseCode: "SECV2223", day: "wednesday", startTime: "10:00", endTime: "12:00", room: "MPK2" }),
      makeClass({ courseCode: "SECJ2203", day: "monday", startTime: "14:00", endTime: "16:00", room: "BK3" }),
    ];
    const clashes = detectClashes(classes, "personal");
    expect(clashes).toHaveLength(1);
    expect(clashes[0].overlapStart).toBe("10:00");
    expect(clashes[0].overlapEnd).toBe("12:00");
    expect(describeOverlap(clashes[0])).toBe("2-hour overlap on Wednesday");
  });

  it("reports no clash for Student 1's clean schedule", () => {
    expect(detectClashes(student1Week(), "personal")).toEqual([]);
  });

  it("does not treat back-to-back classes as a clash", () => {
    const classes = [
      makeClass({ day: "monday", startTime: "08:00", endTime: "10:00" }),
      makeClass({ day: "monday", startTime: "10:00", endTime: "12:00" }),
    ];
    expect(detectClashes(classes, "personal")).toEqual([]);
  });

  it("describes partial overlaps in hours and minutes", () => {
    const [clash] = detectClashes(
      [
        makeClass({ day: "monday", startTime: "14:00", endTime: "15:30" }),
        makeClass({ day: "monday", startTime: "14:00", endTime: "16:00" }),
      ],
      "personal",
    );
    expect(describeOverlap(clash)).toBe("1-hour 30-minute overlap on Monday");
  });
});

describe("scanFacultyClashes (UC06, Administrator)", () => {
  const faculty = [
    // Room double-booking: BK2 on Wednesday 15:00-16:00 (seed data)
    makeClass({ courseCode: "SECR2213", day: "wednesday", startTime: "14:00", endTime: "16:00", room: "BK2", lecturerIds: ["LEC005"] }),
    makeClass({ courseCode: "SECI2143", day: "wednesday", startTime: "15:00", endTime: "17:00", room: "BK2", lecturerIds: ["LEC004"] }),
    // Lecturer overlap: LEC002 on Monday 14:00-15:00 in two rooms
    makeClass({ courseCode: "SECJ2203", day: "monday", startTime: "14:00", endTime: "15:00", room: "BK2", lecturerIds: ["LEC002"], studentGroups: ["01"] }),
    makeClass({ courseCode: "SECJ2203", day: "monday", startTime: "14:00", endTime: "16:00", room: "BK3", lecturerIds: ["LEC002"], studentGroups: ["02"] }),
    // Same time, different room and lecturer: not a faculty clash
    makeClass({ courseCode: "SECV3104", day: "wednesday", startTime: "10:00", endTime: "12:00", room: "DAL", lecturerIds: ["LEC001"] }),
    makeClass({ courseCode: "SECV2223", day: "wednesday", startTime: "10:00", endTime: "12:00", room: "MPK2", lecturerIds: ["LEC003"] }),
  ];

  it("separates room double-bookings from lecturer clashes", () => {
    const report = scanFacultyClashes(faculty);
    expect(report.roomDoubleBookings).toHaveLength(1);
    expect(report.roomDoubleBookings[0].first.room).toBe("BK2");
    expect(describeOverlap(report.roomDoubleBookings[0])).toBe("1-hour overlap on Wednesday");
    expect(report.lecturerClashes).toHaveLength(1);
    expect(report.lecturerClashes[0].reasons).toContain("lecturer");
    expect(report.all).toHaveLength(2);
  });
});
