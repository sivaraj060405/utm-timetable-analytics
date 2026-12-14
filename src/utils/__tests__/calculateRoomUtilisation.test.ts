import { describe, expect, it } from "vitest";
import {
  ROOM_TIME_SLOTS,
  STATUS_LABEL,
  calculateRoomUtilisation,
  checkBookingStatus,
} from "../../controllers/roomController";
import type { Room, RoomBooking } from "../../types/rooms";

const room = (id: string, building: string, scheduleKnown = true): Room => ({
  id,
  name: id,
  shortName: id,
  building,
  type: "Lecture Room",
  capacity: 40,
  scheduleKnown,
});
const booking = (roomId: string, startTime: string, endTime: string, courseCode = "SECX0000"): RoomBooking => ({
  id: `${roomId}-${startTime}-${courseCode}`,
  roomId,
  day: "wednesday",
  startTime,
  endTime,
  courseCode,
  courseName: courseCode,
});

const rooms = [room("BK1", "N28"), room("BK2", "N28"), room("BK3", "N28"), room("MPK1", "N28A"), room("UXLAB", "N28A", false)];
const bookings = [
  booking("BK2", "14:00", "16:00", "SECR2213"),
  booking("BK2", "15:00", "17:00", "SECI2143"),
  booking("BK1", "08:00", "10:00"),
  booking("BK1", "16:00", "17:00", "SECJ2013"),
];
const slot1416 = ROOM_TIME_SLOTS.find((s) => s.id === "14-16")!;

describe("checkBookingStatus (UC07)", () => {
  it("gives each room one of the three exact statuses", () => {
    const rows = checkBookingStatus(rooms, bookings, { day: "wednesday", slot: slot1416 });
    const byRoom = Object.fromEntries(rows.map((r) => [r.room.id, r.label]));
    expect(byRoom).toEqual({
      BK1: "No scheduled booking",
      BK2: "Scheduled booking",
      BK3: "No scheduled booking",
      MPK1: "No scheduled booking",
      UXLAB: "Schedule unknown",
    });
    expect(Object.values(STATUS_LABEL)).toEqual(["Scheduled booking", "No scheduled booking", "Schedule unknown"]);
  });

  it("finds the next booking after the chosen slot", () => {
    const rows = checkBookingStatus(rooms, bookings, { day: "wednesday", slot: slot1416 });
    expect(rows.find((r) => r.room.id === "BK1")?.nextBooking?.courseCode).toBe("SECJ2013");
    expect(rows.find((r) => r.room.id === "UXLAB")?.nextBooking).toBeNull();
  });

  it("filters by building block and room search", () => {
    expect(checkBookingStatus(rooms, bookings, { day: "wednesday", slot: slot1416, block: "N28A" })).toHaveLength(2);
    expect(checkBookingStatus(rooms, bookings, { day: "wednesday", slot: slot1416, search: "bk" })).toHaveLength(3);
  });
});

describe("calculateRoomUtilisation (UC08)", () => {
  it("computes occupancy as booked / known rooms", () => {
    const result = calculateRoomUtilisation(rooms, bookings, { day: "wednesday", slot: slot1416 });
    expect(result.knownRooms).toBe(4);
    expect(result.bookedRooms).toBe(1);
    expect(result.noBookingRooms).toBe(3);
    expect(result.unknownRooms).toBe(1);
    expect(result.occupancyPercentage).toBe(25);
  });

  it("finds the most and least scheduled rooms and the busiest time slot", () => {
    const result = calculateRoomUtilisation(rooms, bookings, { day: "wednesday", slot: slot1416 });
    expect(result.mostScheduled?.room.id).toBe("BK2");
    expect(result.leastScheduled?.room.id).toBe("BK1");
    expect(result.busiestSlot?.slot.id).toBe("16-18");
    expect(result.busiestSlot?.roomBookings).toBe(2);
  });

  it("returns no percentage when no room has a known schedule", () => {
    const result = calculateRoomUtilisation([room("X", "N28", false)], [], { day: "monday", slot: slot1416 });
    expect(result.occupancyPercentage).toBeNull();
  });
});
