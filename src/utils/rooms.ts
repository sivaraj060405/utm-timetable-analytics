import type { Room, RoomBooking, RoomScheduleStatus, TimeSlot } from "../types/rooms";
import type { Weekday } from "../types/timetable";
import { timeToMinutes } from "./timetable";

export function bookingOverlapsSlot(booking: RoomBooking, slot: TimeSlot) {
  return (
    timeToMinutes(booking.startTime) < timeToMinutes(slot.endTime) &&
    timeToMinutes(slot.startTime) < timeToMinutes(booking.endTime)
  );
}

export function getRoomStatus(
  room: Room,
  bookings: RoomBooking[],
  day: Weekday,
  slot: TimeSlot,
): RoomScheduleStatus {
  if (!room.scheduleKnown) return "unknown";
  const hasBooking = bookings.some(
    (booking) =>
      booking.roomId === room.id && booking.day === day && bookingOverlapsSlot(booking, slot),
  );
  return hasBooking ? "booked" : "no-booking";
}

export function getOccupancySummary(
  rooms: Room[],
  bookings: RoomBooking[],
  day: Weekday,
  slot: TimeSlot,
) {
  const statuses = rooms.map((room) => getRoomStatus(room, bookings, day, slot));
  const knownRooms = statuses.filter((status) => status !== "unknown").length;
  const bookedRooms = statuses.filter((status) => status === "booked").length;
  const noBookingRooms = statuses.filter((status) => status === "no-booking").length;
  const unknownRooms = statuses.filter((status) => status === "unknown").length;
  return {
    knownRooms,
    bookedRooms,
    noBookingRooms,
    unknownRooms,
    occupancyPercentage: knownRooms ? Math.round((bookedRooms / knownRooms) * 100) : null,
  };
}

export function getRoomUsage(rooms: Room[], bookings: RoomBooking[], day: Weekday) {
  return rooms
    .filter((room) => room.scheduleKnown)
    .map((room) => {
      const roomBookings = bookings.filter(
        (booking) => booking.roomId === room.id && booking.day === day,
      );
      const minutes = roomBookings.reduce(
        (total, booking) =>
          total + Math.max(0, timeToMinutes(booking.endTime) - timeToMinutes(booking.startTime)),
        0,
      );
      return { room, sessions: roomBookings.length, minutes };
    })
    .sort((first, second) => second.sessions - first.sessions || second.minutes - first.minutes);
}

export function getTimeSlotUsage(
  rooms: Room[],
  bookings: RoomBooking[],
  day: Weekday,
  slots: TimeSlot[],
) {
  const knownRooms = rooms.filter((room) => room.scheduleKnown);
  return slots.map((slot) => {
    const roomBookings = knownRooms.filter((room) =>
      bookings.some(
        (booking) =>
          booking.roomId === room.id && booking.day === day && bookingOverlapsSlot(booking, slot),
      ),
    ).length;
    return {
      slot,
      roomBookings,
      noBookingRooms: knownRooms.length - roomBookings,
      usageMinutes: bookings
        .filter((booking) => booking.day === day && bookingOverlapsSlot(booking, slot))
        .reduce((total, booking) => {
          const overlapStart = Math.max(
            timeToMinutes(booking.startTime),
            timeToMinutes(slot.startTime),
          );
          const overlapEnd = Math.min(timeToMinutes(booking.endTime), timeToMinutes(slot.endTime));
          return total + Math.max(0, overlapEnd - overlapStart);
        }, 0),
    };
  });
}
