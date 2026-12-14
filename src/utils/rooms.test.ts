import { describe, expect, it } from "vitest";
import type { Room, RoomBooking, TimeSlot } from "../types/rooms";
import {
  bookingOverlapsSlot,
  getOccupancySummary,
  getRoomStatus,
  getRoomUsage,
  getTimeSlotUsage,
} from "./rooms";

const slot: TimeSlot = { id: "08-10", label: "8–10", startTime: "08:00", endTime: "10:00" };
const laterSlot: TimeSlot = { id: "10-12", label: "10–12", startTime: "10:00", endTime: "12:00" };

const known: Room = {
  id: "R1",
  name: "Room 1",
  shortName: "R1",
  building: "N28",
  type: "Lecture Room",
  scheduleKnown: true,
};
const free: Room = { ...known, id: "R2", name: "Room 2", shortName: "R2" };
const unknown: Room = { ...known, id: "R3", name: "Room 3", shortName: "R3", scheduleKnown: false };

function booking(overrides: Partial<RoomBooking>): RoomBooking {
  return {
    id: "b",
    roomId: "R1",
    day: "monday",
    startTime: "09:00",
    endTime: "10:30",
    courseCode: "X",
    courseName: "X",
    ...overrides,
  };
}

describe("room status", () => {
  const bookings = [booking({})];

  it("detects bookings that overlap a slot, excluding touching edges", () => {
    expect(bookingOverlapsSlot(booking({ startTime: "10:00", endTime: "11:00" }), slot)).toBe(
      false,
    );
    expect(bookingOverlapsSlot(booking({ startTime: "07:00", endTime: "08:00" }), slot)).toBe(
      false,
    );
    expect(bookingOverlapsSlot(booking({ startTime: "09:59", endTime: "11:00" }), slot)).toBe(true);
  });

  it("reports booked, no-booking and unknown rooms", () => {
    expect(getRoomStatus(known, bookings, "monday", slot)).toBe("booked");
    expect(getRoomStatus(known, bookings, "tuesday", slot)).toBe("no-booking");
    expect(getRoomStatus(free, bookings, "monday", slot)).toBe("no-booking");
    expect(getRoomStatus(unknown, bookings, "monday", slot)).toBe("unknown");
  });

  it("excludes unknown rooms from the occupancy percentage", () => {
    expect(getOccupancySummary([known, free, unknown], bookings, "monday", slot)).toEqual({
      knownRooms: 2,
      bookedRooms: 1,
      noBookingRooms: 1,
      unknownRooms: 1,
      occupancyPercentage: 50,
    });
  });

  it("returns no percentage when no room schedule is known", () => {
    expect(getOccupancySummary([unknown], bookings, "monday", slot).occupancyPercentage).toBeNull();
  });
});

describe("room usage", () => {
  const bookings = [
    booking({ id: "1", roomId: "R1", startTime: "08:00", endTime: "10:00" }),
    booking({ id: "2", roomId: "R1", startTime: "11:00", endTime: "12:00" }),
    booking({ id: "3", roomId: "R2", startTime: "09:00", endTime: "11:00" }),
    booking({ id: "4", roomId: "R2", day: "tuesday" }),
  ];

  it("counts sessions and minutes per known room for the day, busiest first", () => {
    const usage = getRoomUsage([free, known, unknown], bookings, "monday");
    expect(usage.map((item) => [item.room.id, item.sessions, item.minutes])).toEqual([
      ["R1", 2, 180],
      ["R2", 1, 120],
    ]);
  });

  it("counts rooms with bookings and overlapping minutes per slot", () => {
    const usage = getTimeSlotUsage([known, free], bookings, "monday", [slot, laterSlot]);
    expect(
      usage.map((item) => [
        item.slot.id,
        item.roomBookings,
        item.noBookingRooms,
        item.usageMinutes,
      ]),
    ).toEqual([
      ["08-10", 2, 0, 180],
      ["10-12", 2, 0, 120],
    ]);
  });
});
