/**
 * :SPA Controller calculations for UC07 (room availability) and UC08 (room utilisation),
 * as in sequence diagrams 5.3, 5.6 and 5.9.
 */
import type { Room, RoomBooking, RoomScheduleStatus, TimeSlot } from "../types/rooms";
import type { Weekday } from "../types/timetable";
import { getOccupancySummary, getRoomStatus, getRoomUsage, getTimeSlotUsage } from "../utils/rooms";
import { timeToMinutes } from "../utils/timetable";

/** The three statuses of SRS Section 2.7, exactly as they are shown to users. */
export const STATUS_LABEL: Record<RoomScheduleStatus, string> = {
  booked: "Scheduled booking",
  "no-booking": "No scheduled booking",
  unknown: "Schedule unknown",
};

export const ROOM_TIME_SLOTS: TimeSlot[] = [
  { id: "08-10", label: "8:00 AM – 10:00 AM", startTime: "08:00", endTime: "10:00" },
  { id: "10-12", label: "10:00 AM – 12:00 PM", startTime: "10:00", endTime: "12:00" },
  { id: "12-14", label: "12:00 PM – 2:00 PM", startTime: "12:00", endTime: "14:00" },
  { id: "14-16", label: "2:00 PM – 4:00 PM", startTime: "14:00", endTime: "16:00" },
  { id: "16-18", label: "4:00 PM – 6:00 PM", startTime: "16:00", endTime: "18:00" },
];

export type RoomFilters = {
  day: Weekday;
  slot: TimeSlot;
  /** "all", "N28" or "N28A" */
  block?: string;
  search?: string;
};

export type RoomStatusRow = {
  room: Room;
  status: RoomScheduleStatus;
  label: string;
  /** First booking that starts at or after the end of the chosen slot, on the same day. */
  nextBooking: RoomBooking | null;
};

export function filterRooms(rooms: Room[], filters: Pick<RoomFilters, "block" | "search">): Room[] {
  const block = filters.block && filters.block !== "all" ? filters.block.toUpperCase() : null;
  const query = (filters.search ?? "").trim().toLowerCase();
  return rooms.filter((room) => {
    if (block && room.building.toUpperCase() !== block) return false;
    if (!query) return true;
    return [room.id, room.name, room.shortName, room.type].some((v) => v.toLowerCase().includes(query));
  });
}

/** UC07 step 4: marks every room as Scheduled booking, No scheduled booking or Schedule unknown. */
export function checkBookingStatus(rooms: Room[], bookings: RoomBooking[], filters: RoomFilters): RoomStatusRow[] {
  return filterRooms(rooms, filters).map((room) => {
    const status = getRoomStatus(room, bookings, filters.day, filters.slot);
    const nextBooking =
      status === "unknown"
        ? null
        : (bookings
            .filter(
              (b) =>
                b.roomId === room.id &&
                b.day === filters.day &&
                timeToMinutes(b.startTime) >= timeToMinutes(filters.slot.endTime),
            )
            .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))[0] ?? null);
    return { room, status, label: STATUS_LABEL[status], nextBooking };
  });
}

export type RoomUtilisation = ReturnType<typeof getOccupancySummary> & {
  roomUsage: ReturnType<typeof getRoomUsage>;
  timeSlotUsage: ReturnType<typeof getTimeSlotUsage>;
  mostScheduled: ReturnType<typeof getRoomUsage>[number] | null;
  leastScheduled: ReturnType<typeof getRoomUsage>[number] | null;
  busiestSlot: ReturnType<typeof getTimeSlotUsage>[number] | null;
};

/**
 * UC08: occupancy = rooms with a booking / rooms with a known schedule x 100
 * (SRS Section 2.7), plus per-room and per-time-slot usage for the charts.
 */
export function calculateRoomUtilisation(
  rooms: Room[],
  bookings: RoomBooking[],
  filters: RoomFilters,
  slots: TimeSlot[] = ROOM_TIME_SLOTS,
): RoomUtilisation {
  const scoped = filterRooms(rooms, filters);
  const occupancy = getOccupancySummary(scoped, bookings, filters.day, filters.slot);
  const roomUsage = getRoomUsage(scoped, bookings, filters.day);
  const timeSlotUsage = getTimeSlotUsage(scoped, bookings, filters.day, slots);
  const used = roomUsage.filter((r) => r.sessions > 0);
  const busiestSlot = timeSlotUsage.reduce<RoomUtilisation["busiestSlot"]>(
    (best, item) => (item.roomBookings > (best?.roomBookings ?? 0) ? item : best),
    null,
  );
  return {
    ...occupancy,
    roomUsage,
    timeSlotUsage,
    mostScheduled: used[0] ?? null,
    leastScheduled: used.length > 1 ? used[used.length - 1] : null,
    busiestSlot,
  };
}
