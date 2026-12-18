/**
 * Loads timetable and room data for the pages (UC02-UC08) and keeps it in a
 * small in-memory cache, so switching tabs does not refetch. The cache is
 * emptied on logout (UC09), so nothing from one user is shown to the next.
 */
import { useCallback, useEffect, useState } from "react";
import type { AppSession } from "../auth/session";
import type { Room, RoomBooking } from "../types/rooms";
import type { SemesterOption } from "../types/timetable";
import type { PersonSummary, Room as ApiRoom, TimetableEntry } from "../types/api";
import {
  ApiError,
  ajaxGetFacultyTimetable,
  ajaxGetPeople,
  ajaxGetPersonTimetable,
  ajaxGetVenueTimetable,
  ajaxGetRoomBookings,
  ajaxGetSemesters,
  ajaxGetTimetable,
  type PeopleType,
} from "./apiClient";
import { termFromSemesterId, toRoomBookings, toRooms, toSemesterOption, toTimetableClasses, type MappedTimetable } from "./mappers";

const cache = new Map<string, Promise<unknown>>();

export function clearDataCache() {
  cache.clear();
}

function cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  let pending = cache.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = loader().catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, pending);
  }
  return pending;
}

export type LoadStatus = "loading" | "ready" | "error" | "expired";

export type LoadState<T> = {
  status: LoadStatus;
  data: T | null;
  error: string;
  reload: () => void;
};

function useLoader<T>(key: string | null, loader: () => Promise<T>): LoadState<T> {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string | null; status: LoadStatus; data: T | null; error: string }>({
    key: null,
    status: "loading",
    data: null,
    error: "",
  });

  useEffect(() => {
    if (!key) return;
    let active = true;
    setState((previous) => ({ key, status: "loading", data: previous.key === key ? previous.data : null, error: "" }));
    cached(key, loader)
      .then((data) => {
        if (active) setState({ key, status: "ready", data, error: "" });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const expired = err instanceof ApiError && err.isUnauthenticated;
        const message = err instanceof Error ? err.message : "Something went wrong.";
        setState({ key, status: expired ? "expired" : "error", data: null, error: message });
      });
    return () => {
      active = false;
    };
    // The loader is recreated every render; the key identifies what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  const reload = useCallback(() => {
    if (key) cache.delete(key);
    setNonce((n) => n + 1);
  }, [key]);

  // Until the effect runs for a new key, report loading rather than stale data.
  if (state.key !== key) return { status: "loading", data: null, error: "", reload };
  return { ...state, reload };
}

/** The term that is running today at UTM: Semester 1 from September to February, Semester 2 from March to August. */
export function currentTermId(today = new Date()): string {
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  if (month >= 9) return `${year}/${year + 1}-1`;
  if (month <= 2) return `${year - 1}/${year}-1`;
  return `${year - 1}/${year}-2`;
}

/** Picks the term the server marked as default, else today's term when it exists, otherwise the newest one. */
export function defaultSemesterId(options: SemesterOption[], today = new Date()): string {
  const marked = options.find((o) => o.isDefault);
  if (marked) return marked.id;
  const current = currentTermId(today);
  return options.find((o) => o.id === current)?.id ?? options[0]?.id ?? current;
}

export function useSemesters(session: AppSession): LoadState<SemesterOption[]> {
  return useLoader(`${session.id}:semesters`, async () => {
    const response = await ajaxGetSemesters();
    return response.data.map(toSemesterOption);
  });
}

export type TimetableData = MappedTimetable & { entries: TimetableEntry[] };

/** Students: own Registered classes. Lecturers: own sections. Administrators: the whole faculty. */
export function useTimetable(session: AppSession, semesterId: string | null): LoadState<TimetableData> {
  const term = semesterId ? termFromSemesterId(semesterId) : null;
  const scope = session.principal.role === "admin" ? "faculty" : "personal";
  return useLoader(term ? `${session.id}:${scope}:${semesterId}` : null, async () => {
    const response =
      scope === "faculty" ? await ajaxGetFacultyTimetable(term ?? undefined) : await ajaxGetTimetable(term ?? undefined);
    return { ...toTimetableClasses(response.data.entries), entries: response.data.entries };
  });
}

export type RoomData = {
  rooms: Room[];
  bookings: RoomBooking[];
  slotTimesEstimated: boolean;
  warnings: string[];
  source: "database" | "ttms";
};

export function useRoomData(session: AppSession, semesterId: string | null): LoadState<RoomData> {
  const term = semesterId ? termFromSemesterId(semesterId) : null;
  return useLoader(term ? `${session.id}:rooms:${semesterId}` : null, async () => {
    const response = await ajaxGetRoomBookings(term ?? undefined);
    const payload = response.data;
    return {
      rooms: toRooms(payload.rooms, payload.roomsWithSchedule),
      bookings: toRoomBookings(payload.bookings),
      slotTimesEstimated: payload.slotTimesEstimated,
      warnings: response.meta.warnings ?? [],
      source: response.meta.source,
    };
  });
}

/** Semester list plus the selected semester, shared by the three dashboards. */
export function useSemesterSelection(session: AppSession, initialId: string | null = null) {
  const semesters = useSemesters(session);
  const options = semesters.data ?? [];
  const [chosen, setChosen] = useState<string | null>(initialId);
  const semesterId = chosen && options.some((o) => o.id === chosen) ? chosen : options.length ? defaultSemesterId(options) : null;
  const selected = options.find((o) => o.id === semesterId) ?? null;
  return { semesters, options, semesterId, selected, setSemesterId: setChosen, defaultId: options.length ? defaultSemesterId(options) : null };
}

// ------------------------------------------------ UC10 / UC11 lookups

export function usePeople(session: AppSession, type: PeopleType | null): LoadState<PersonSummary[]> {
  return useLoader(type ? `${session.id}:people:${type}` : null, async () => (await ajaxGetPeople(type!)).data);
}

export type LookupTimetable = TimetableData & { title: string; subtitle: string; person?: PersonSummary; room?: ApiRoom };

/** UC11: another person's weekly timetable for the chosen semester. */
export function usePersonTimetable(session: AppSession, userId: string | null, semesterId: string | null): LoadState<LookupTimetable> {
  const term = semesterId ? termFromSemesterId(semesterId) : null;
  return useLoader(userId && term ? `${session.id}:person:${userId}:${semesterId}` : null, async () => {
    const { data } = await ajaxGetPersonTimetable(userId!, term ?? undefined);
    return {
      ...toTimetableClasses(data.entries),
      entries: data.entries,
      person: data.person,
      title: data.person.fullName,
      subtitle: `${data.person.role === "Student" ? "Student" : "Lecturer"}${data.person.utmId ? ` · ${data.person.utmId}` : ""}`,
    };
  });
}

/** UC10: the weekly timetable of one venue for the chosen semester. */
export function useVenueTimetable(session: AppSession, roomCode: string | null, semesterId: string | null): LoadState<LookupTimetable> {
  const term = semesterId ? termFromSemesterId(semesterId) : null;
  return useLoader(roomCode && term ? `${session.id}:venue:${roomCode}:${semesterId}` : null, async () => {
    const { data } = await ajaxGetVenueTimetable(roomCode!, term ?? undefined);
    const room = data.room;
    const type = room.roomType === "Lab" ? "Laboratory" : room.roomType;
    return {
      ...toTimetableClasses(data.entries),
      entries: data.entries,
      room,
      title: `${room.roomCode} · ${room.roomName}`,
      subtitle: [`Block ${room.buildingBlock}`, type, room.capacity ? `${room.capacity} seats` : null].filter(Boolean).join(" · "),
    };
  });
}
