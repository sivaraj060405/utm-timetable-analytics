// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { SessionProvider } from "./auth/SessionContext";
import { SESSION_STORAGE_KEY } from "./auth/session";
import { clearDataCache } from "./controllers/dataController";
import type { TimetableEntry, UserProfile } from "./types/api";
import { ThemeProvider } from "./theme";

const WAIT = { timeout: 3000 };
const meta = { source: "database", generatedAt: "2026-12-14T04:00:00.000Z" };
const TOKEN = "test-token-0123456789abcdefghijklmnopqrstuv";

const USERS: Record<string, UserProfile & { password: string }> = {
  A24CS0001: { userId: "STU001", utmId: "A24CS0001", fullName: "Nur Aina Sofea", email: "aina@graduate.utm.my", role: "Student", facultyCode: "FC", password: "Student@2026" },
  STF1002: { userId: "LEC002", utmId: "STF1002", fullName: "Dr. Lim Wei Jie", email: "lim@utm.my", role: "Lecturer", facultyCode: "FC", password: "Lecturer@2026" },
};

const entry = (overrides: Partial<TimetableEntry>): TimetableEntry => ({
  slotId: "SL1", sectionId: "S1", courseCode: "SECV3104", courseName: "Application Development", creditHours: 4,
  sectionNumber: "01", academicSession: "2026/2027", semester: 1, enrolledCount: 40, lecturerId: "LEC001",
  lecturerName: "Dr. Nur Aisyah binti Ahmad", roomCode: "DAL", roomName: "Data Analytics Laboratory", buildingBlock: "N28",
  roomType: "Lab", capacity: 40, dayOfWeek: "Wed", startTime: "10:00", endTime: "12:00", durationHours: 2, classType: "LAB",
  ...overrides,
});

/** A small stand-in for the Express API: enough routes for the screens these tests open. */
function installFakeApi() {
  let signedIn: (UserProfile & { password: string }) | null = null;
  const calls: string[] = [];
  const json = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.pathname}`);
    const authorised = (init?.headers as Record<string, string> | undefined)?.Authorization === `Bearer ${TOKEN}` && signedIn;

    if (url.pathname === "/api/auth/login" && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { utmId: string; password: string; role?: string };
      const user = USERS[body.utmId.toUpperCase()];
      if (!user || user.password !== body.password || body.role !== undefined)
        return json(401, { error: { code: "INVALID_CREDENTIALS", message: "Invalid UTM ID or password." } });
      signedIn = user;
      const { password: _password, ...profile } = user;
      return json(201, { data: { token: TOKEN, sessionId: "sess-1", expiresAt: "2099-01-01T00:00:00.000Z", user: profile, authSource: "database" } });
    }
    if (!authorised) return json(401, { error: { code: "UNAUTHENTICATED", message: "Your session has expired. Please sign in again." } });
    const { password: _password, ...profile } = signedIn!;

    switch (url.pathname) {
      case "/api/auth/me":
        return json(200, { data: { user: profile, sessionId: "sess-1", expiresAt: "2099-01-01T00:00:00.000Z" } });
      case "/api/auth/logout":
        signedIn = null;
        return json(204, null);
      case "/api/semesters":
        return json(200, { data: [{ academicSession: "2026/2027", semester: 1, label: "2026/2027 - Semester 1" }], meta });
      case "/api/timetable":
        return json(200, {
          data: {
            academicSession: "2026/2027",
            semester: 1,
            entries: [
              entry({ slotId: "A", courseCode: "SECV3104" }),
              entry({ slotId: "B", courseCode: "SECV2223", courseName: "Web Programming", roomCode: "MPK2", roomName: "Makmal Pengkomputeran 2", buildingBlock: "N28A" }),
              entry({ slotId: "C", courseCode: "SECJ2203", courseName: "Software Engineering", dayOfWeek: "Mon", startTime: "14:00", endTime: "16:00", roomCode: "BK3", roomType: "Lecture Room", classType: "LECTURE" }),
            ],
          },
          meta,
        });
      case "/api/rooms":
        return json(200, { data: [], meta });
      case "/api/rooms/bookings":
        return json(200, { data: { academicSession: "2026/2027", semester: 1, rooms: [], bookings: [], roomsWithSchedule: [], slotTimesEstimated: false }, meta });
      default:
        return json(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

function renderApp() {
  return render(
    <ThemeProvider>
      <SessionProvider>
        <App />
      </SessionProvider>
    </ThemeProvider>,
  );
}

async function signIn(utmId: string, password: string, remember = false) {
  await screen.findByRole("heading", { name: "Welcome back" }, WAIT);
  fireEvent.change(screen.getByLabelText("UTM ID or username"), { target: { value: utmId } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  if (remember) fireEvent.click(screen.getByLabelText("Remember me"));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Sign In/ }));
  });
}

const mainNavigation = () => within(screen.getByRole("navigation", { name: "Main navigation" }));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearDataCache();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UC01 login", () => {
  it("shows the login screen straight away when there is no saved session", async () => {
    const api = installFakeApi();
    renderApp();
    expect(await screen.findByRole("heading", { name: "Welcome back" }, WAIT)).toBeTruthy();
    expect(api.calls).not.toContain("GET /api/auth/me");
    expect(screen.queryByText(/Demo Mode/)).toBeNull();
    // The role comes from the account, so the login form has no role selector.
    expect(screen.queryByRole("button", { name: "Student" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Administrator" })).toBeNull();
  });

  it("asks for both fields before contacting the server", async () => {
    const api = installFakeApi();
    renderApp();
    await screen.findByRole("heading", { name: "Welcome back" }, WAIT);
    fireEvent.click(screen.getByRole("button", { name: /Sign In/ }));
    expect(screen.getByText("Enter your UTM ID.")).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
    expect(api.calls).toEqual([]);
  });

  it("rejects a wrong password without signing in", async () => {
    installFakeApi();
    renderApp();
    await signIn("A24CS0001", "wrong-password");
    expect(await screen.findByText("Invalid UTM ID or password.", {}, WAIT)).toBeTruthy();
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it("signs a student in to their own timetable and flags the Wednesday clash", async () => {
    installFakeApi();
    renderApp();
    await signIn("A24CS0001", "Student@2026");
    expect(await screen.findByRole("heading", { name: "My Timetable" }, WAIT)).toBeTruthy();
    expect(await screen.findByText(/2-hour overlap on Wednesday/, {}, WAIT)).toBeTruthy();
    expect(mainNavigation().getByRole("button", { name: "Rooms" })).toBeTruthy();
  });

  it("signs a lecturer in to the teaching timetable", async () => {
    installFakeApi();
    renderApp();
    await signIn("STF1002", "Lecturer@2026");
    expect(await screen.findByRole("heading", { name: "My Teaching Timetable" }, WAIT)).toBeTruthy();
  });
});

describe("UC09 session handling", () => {
  it("remembers a session across a reload, then clears it on logout", async () => {
    installFakeApi();
    const first = renderApp();
    await signIn("A24CS0001", "Student@2026", true);
    await screen.findByRole("heading", { name: "My Timetable" }, WAIT);
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toContain("A24CS0001");
    first.unmount();

    renderApp();
    expect(await screen.findByRole("heading", { name: "My Timetable" }, WAIT)).toBeTruthy();
    await act(async () => {
      fireEvent.click(mainNavigation().getByRole("button", { name: "Logout" }));
    });
    expect(await screen.findByRole("heading", { name: "Welcome back" }, WAIT)).toBeTruthy();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it("returns to login when the server no longer accepts a saved token", async () => {
    installFakeApi();
    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        id: "sess-old",
        token: TOKEN,
        principal: { id: "STU001", utmId: "A24CS0001", displayName: "Nur Aina Sofea", role: "student" },
        expiresAt: "2099-01-01T00:00:00.000Z",
        remembered: false,
      }),
    );
    renderApp();
    expect(await screen.findByRole("heading", { name: "Welcome back" }, WAIT)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "My Timetable" })).toBeNull();
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
