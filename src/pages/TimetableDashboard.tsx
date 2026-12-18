import { useEffect, useMemo, useState } from "react";
import {
  BottomNavigation,
  EmptyState,
  SecondaryButton,
  ThemeToggle,
  type NavigationItem,
} from "../components/ui";
import AlertBell from "../components/AlertBell";
import { dataScopeForRole, navigationForRole } from "../auth/rbac";
import { useActiveSession } from "../auth/SessionContext";
import { useSemesterSelection, useTimetable } from "../controllers/dataController";
import { NOT_AVAILABLE } from "../controllers/mappers";
import { describeOverlap, scanFacultyClashes } from "../controllers/timetableController";
import type { ClashReason, TimetableClash, TimetableClass, Weekday } from "../types/timetable";
import { searchTimetable } from "../utils/search";
import { detectClashes, formatTime, getSummary, timeToMinutes, WEEKDAYS } from "../utils/timetable";

type ViewMode = "cards" | "table" | "week";

const VIEW_LABELS: Record<ViewMode, string> = { cards: "Cards", table: "Table", week: "Week" };

type TimetableDashboardProps = {
  onNavigate: (screen: NavigationItem) => void;
  onLogout: () => void;
  /** UC10/UC11: opens the timetable lookup (lecturers, venues; students for the Administrator). */
  onOpenLookup?: () => void;
};

const CLASH_REASON_LABELS: Record<ClashReason, string> = {
  room: "same room",
  lecturer: "same lecturer",
  section: "same course section",
  student: "shared students",
};

export type IconName =
  | "bell"
  | "calendar"
  | "chart"
  | "clock"
  | "door"
  | "grid"
  | "logout"
  | "pin"
  | "rooms"
  | "search"
  | "user"
  | "warning"
  | "x";

export function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    chart: <path d="M4 20V10m6 10V4m6 16v-7m4 7H2" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    door: (
      <>
        <path d="M5 21V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v17" />
        <path d="M9 21V7h6v14M3 21h18" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    rooms: (
      <>
        <path d="M4 21V5a2 2 0 0 1 2-2h9v18M15 8h5v13M2 21h20" />
        <path d="M8 7h3M8 11h3M8 15h3" />
      </>
    ),
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 21c.5-4.5 2.8-6.5 7-6.5s6.5 2 7 6.5" />
      </>
    ),
    warning: (
      <>
        <path d="M10.3 3.8 2.4 18a2 2 0 0 0 1.8 3h15.6a2 2 0 0 0 1.8-3L13.7 3.8a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    x: <path d="m6 6 12 12M18 6 6 18" />,
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function SkeletonSchedule() {
  return (
    <div className="schedule-skeleton" aria-label="Loading timetable">
      {[0, 1].map((item) => (
        <div className="skeleton-card" key={item}>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

export function ClassCard({
  item,
  compact = false,
  clashing = false,
  onOpen,
}: {
  item: TimetableClass;
  compact?: boolean;
  clashing?: boolean;
  onOpen: (item: TimetableClass) => void;
}) {
  return (
    <button
      type="button"
      className={`class-card course-${item.color} ${compact ? "compact" : ""} ${clashing ? "clashing" : ""}`}
      onClick={() => onOpen(item)}
      aria-label={`View ${item.courseCode} details${clashing ? " (timetable clash)" : ""}`}
    >
      <span className="course-stripe" />
      <span className="class-card-body">
        <span className="class-card-top">
          <span>
            <strong>{item.courseCode}</strong>
            <small>{item.courseName}</small>
          </span>
          {clashing ? <em className="clash-badge">Clash</em> : item.classType && <em>{item.classType}</em>}
        </span>
        <span className="class-time">
          <Icon name="clock" />
          {formatTime(item.startTime)} – {formatTime(item.endTime)}
        </span>
        {!compact && (
          <>
            <span className="class-place">
              <Icon name="pin" />
              {item.room ? `Room ${item.room}` : "Room unavailable"}
            </span>
            {item.lecturer && (
              <span className="class-lecturer">
                <Icon name="user" />
                {item.lecturer}
              </span>
            )}
            {item.sectionNumber ? (
              <span className="class-lecturer">
                <Icon name="grid" />
                Section {item.sectionNumber}
                {item.enrolledCount !== undefined && item.enrolledCount !== null
                  ? ` · ${item.enrolledCount} enrolled`
                  : ""}
              </span>
            ) : null}
          </>
        )}
      </span>
      <span className="card-chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

export default function TimetableDashboard({ onNavigate, onLogout, onOpenLookup }: TimetableDashboardProps) {
  const { session, principal } = useActiveSession();
  const role = principal.role;
  const { semesters: semesterState, options: semesters, semesterId, selected, setSemesterId, defaultId } =
    useSemesterSelection(session);
  const timetable = useTimetable(session, semesterId);
  const [selectedDay, setSelectedDay] = useState<Weekday>(() => {
    const today = new Date().getDay();
    return WEEKDAYS[today >= 1 && today <= 5 ? today - 1 : 0].id;
  });
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedClass, setSelectedClass] = useState<TimetableClass | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const status =
    semesterState.status === "expired" || timetable.status === "expired"
      ? "expired"
      : semesterState.status === "error" || timetable.status === "error"
        ? "error"
        : semesterState.status === "loading" || timetable.status === "loading"
          ? "loading"
          : "ready";

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const baseRecords = useMemo(() => timetable.data?.classes ?? [], [timetable.data]);
  const skippedCount = timetable.data?.skipped.length ?? 0;
  const records = useMemo(
    () => searchTimetable(baseRecords, searchQuery, role),
    [baseRecords, role, searchQuery],
  );
  const dayRecords = records
    .filter((item) => item.day === selectedDay)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  // Alerts and the weekly summary always cover the whole timetable: a search
  // filters the schedule view but must never hide a clash.
  const clashes = useMemo(
    () => detectClashes(baseRecords, dataScopeForRole(role)),
    [baseRecords, role],
  );
  const facultyReport = useMemo(
    () => (role === "admin" ? scanFacultyClashes(baseRecords) : null),
    [baseRecords, role],
  );
  const clashingIds = useMemo(
    () => new Set(clashes.flatMap((clash) => [clash.first.id, clash.second.id])),
    [clashes],
  );
  const summary = useMemo(() => getSummary(baseRecords), [baseRecords]);
  const displayName = principal.displayName;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "GOOD MORNING" : hour < 18 ? "GOOD AFTERNOON" : "GOOD EVENING";
  const pageTitle =
    role === "admin"
      ? "Faculty Timetable"
      : role === "lecturer"
        ? "My Teaching Timetable"
        : "My Timetable";
  const scheduleDescription =
    role === "admin"
      ? "Faculty teaching sessions from Monday to Friday."
      : role === "lecturer"
        ? "Your assigned teaching sessions from Monday to Friday."
        : "Your classes from Monday to Friday.";

  function changeSemester(id: string) {
    setSemesterId(id);
    setSelectedClass(null);
  }

  function retry() {
    if (semesterState.status === "error") semesterState.reload();
    else timetable.reload();
  }

  function renderClash(clash: TimetableClash) {
    return (
      <article className="clash-card" key={clash.id}>
        <span className="alert-icon">
          <Icon name="warning" />
        </span>
        <div>
          <strong>Timetable Clash Detected</strong>
          <p>
            {clash.first.courseCode}
            {role !== "student" ? `-${clash.first.sectionNumber ?? ""}` : ""} overlaps with{" "}
            {clash.second.courseCode}
            {role !== "student" ? `-${clash.second.sectionNumber ?? ""}` : ""}
            {role === "admin" && clash.reasons.length
              ? ` (${clash.reasons.map((reason) => CLASH_REASON_LABELS[reason]).join(", ")})`
              : ""}
            : {describeOverlap(clash)}.
          </p>
          <span>
            {WEEKDAYS.find((day) => day.id === clash.day)?.label} ·{" "}
            {formatTime(clash.overlapStart)} – {formatTime(clash.overlapEnd)}
          </span>
          <small>
            {clash.first.courseName} ({clash.first.room ?? "Room not available"}) ·{" "}
            {clash.second.courseName} ({clash.second.room ?? "Room not available"})
          </small>
        </div>
      </article>
    );
  }

  return (
    <main className="app-shell dashboard-shell">
      <header className="dashboard-header">
        <div className="dashboard-topbar">
          <div className="app-brand">
            <img src="/utm-logo.png" onError={(event) => { event.currentTarget.style.display = "none"; }} alt="UTM" />
            <span>
              <small>FACULTY OF COMPUTING</small>
              <strong>Timetable Analytics</strong>
            </span>
          </div>
          <div className="header-actions">
            <ThemeToggle />
            <AlertBell
              onActivate={(message, clashCount) => {
                setToast(message);
                if (clashCount > 0) {
                  document
                    .getElementById("alerts-heading")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              }}
            />
            <button
              type="button"
              className="avatar-button"
              aria-label="Open profile"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((open) => !open)}
            >
              {displayName.slice(0, 1).toUpperCase()}
            </button>
          </div>
          {profileOpen && (
            <div className="profile-popover">
              <strong>{displayName}</strong>
              <span>{role}</span>
              <button type="button" onClick={onLogout}>
                Sign out
              </button>
            </div>
          )}
        </div>

        <div className="page-intro">
          <div>
            <p>
              {greeting}, {displayName.toUpperCase()}
            </p>
            <h1>{pageTitle}</h1>
            <span>
              {role === "admin"
                ? "Review faculty-wide teaching schedules."
                : role === "lecturer"
                  ? "Manage your assigned teaching schedule."
                  : "Manage your weekly academic schedule."}
            </span>
          </div>
        </div>
      </header>

      <div className="dashboard-content">
        <section className="semester-card" aria-labelledby="semester-title">
          <span className="semester-icon">
            <Icon name="calendar" />
          </span>
          <label>
            <span id="semester-title">Academic semester</span>
            <strong>
              {selected
                ? `${selected.session} · Semester ${selected.semester}`
                : "Loading semesters…"}
            </strong>
          </label>
          <select
            value={semesterId ?? ""}
            onChange={(event) => changeSemester(event.target.value)}
            aria-label="Select academic semester"
            disabled={!semesters.length}
          >
            {semesters.map((semester) => (
              <option value={semester.id} key={semester.id}>
                {semester.label}
              </option>
            ))}
          </select>
        </section>

        <label className="timetable-search">
          <span>
            {role === "admin"
              ? "Search courses, lecturers, groups, rooms, days or times"
              : role === "lecturer"
                ? "Search your courses, groups, rooms, days or times"
                : "Search your courses, lecturers, rooms or days"}
          </span>
          <div>
            <Icon name="search" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                if (event.target.value.trim() && viewMode === "cards") setViewMode("week");
              }}
              placeholder="Search timetable"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery("")}>
                Clear
              </button>
            )}
          </div>
        </label>

        {onOpenLookup && (
          <button type="button" className="lookup-entry" onClick={onOpenLookup}>
            <span>
              <Icon name="search" />
            </span>
            <span>
              <strong>Look up another timetable</strong>
              <small>
                {role === "admin" ? "Any lecturer, venue or student" : "Any lecturer or venue (lecture room, lab)"}
              </small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}

        <section className="schedule-section" aria-labelledby="weekly-heading">
          <div className="section-heading">
            <div>
              <h2 id="weekly-heading">Weekly Schedule</h2>
              <p>{scheduleDescription}</p>
            </div>
            <div className="view-switcher" role="group" aria-label="Timetable view">
              {(Object.keys(VIEW_LABELS) as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={viewMode === mode ? "active" : ""}
                  aria-pressed={viewMode === mode}
                  onClick={() => setViewMode(mode)}
                >
                  <Icon name={mode === "cards" ? "calendar" : mode === "table" ? "grid" : "chart"} />
                  {VIEW_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>

          {viewMode === "cards" && (
            <div className="day-selector" role="tablist" aria-label="Weekday">
              {WEEKDAYS.map((day) => (
                <button
                  key={day.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedDay === day.id}
                  className={selectedDay === day.id ? "active" : ""}
                  onClick={() => setSelectedDay(day.id)}
                >
                  <span>{day.short.slice(0, 1)}</span>
                  <small>{day.short}</small>
                  {status === "ready" && (
                    <i className="day-count" aria-label={`${records.filter((item) => item.day === day.id).length} classes`}>
                      {records.filter((item) => item.day === day.id).length}
                    </i>
                  )}
                </button>
              ))}
            </div>
          )}

          {status === "loading" && <SkeletonSchedule />}

          {status === "error" && (
            <div className="schedule-state error-state">
              <Icon name="warning" />
              <strong>Unable to retrieve your timetable.</strong>
              <span>{timetable.error || semesterState.error || "Please check your connection and try again."}</span>
              <button type="button" onClick={retry}>
                Retry
              </button>
            </div>
          )}

          {status === "expired" && (
            <div className="schedule-state error-state">
              <Icon name="warning" />
              <strong>Your session has expired.</strong>
              <span>Please sign in again to continue.</span>
              <button type="button" onClick={onLogout}>
                Return to login
              </button>
            </div>
          )}

          {status === "ready" && searchQuery.trim() && records.length === 0 && (
            <EmptyState
              title="No results found"
              description="No permitted timetable records match your search. Try a partial course, person, group, room, day or time."
              icon={<Icon name="search" />}
              action={
                <SecondaryButton type="button" onClick={() => setSearchQuery("")}>
                  Clear Search
                </SecondaryButton>
              }
            />
          )}

          {status === "ready" && !searchQuery.trim() && records.length === 0 && (
            <EmptyState
              title="No timetable available"
              description="No classes are recorded for you in this semester."
              icon={<Icon name="calendar" />}
              action={
                defaultId && defaultId !== semesterId ? (
                  <SecondaryButton type="button" onClick={() => changeSemester(defaultId)}>
                    Return to current semester
                  </SecondaryButton>
                ) : undefined
              }
            />
          )}

          {status === "ready" && records.length > 0 && viewMode === "table" && (
            <div className="timetable-table-wrap" role="region" aria-label="Timetable list" tabIndex={0}>
              <table className="timetable-table">
                <thead>
                  <tr>
                    <th scope="col">Course</th>
                    <th scope="col">Section</th>
                    <th scope="col">Day &amp; time</th>
                    <th scope="col">Room</th>
                    <th scope="col">{role === "student" ? "Lecturer" : role === "lecturer" ? "Enrolled" : "Lecturer / Enrolled"}</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {WEEKDAYS.flatMap((day) =>
                    records
                      .filter((item) => item.day === day.id)
                      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
                      .map((item) => (
                        <tr
                          key={item.id}
                          className={clashingIds.has(item.id) ? "clashing" : ""}
                          onClick={() => setSelectedClass(item)}
                          tabIndex={0}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") setSelectedClass(item);
                          }}
                        >
                          <td>
                            <strong>{item.courseCode}</strong>
                            <small>{item.courseName}</small>
                          </td>
                          <td>{item.sectionNumber ?? NOT_AVAILABLE}</td>
                          <td>
                            {day.short.slice(0, 1) + day.short.slice(1).toLowerCase()}
                            <small>
                              {formatTime(item.startTime)} – {formatTime(item.endTime)}
                            </small>
                          </td>
                          <td>{item.room ?? NOT_AVAILABLE}</td>
                          <td>
                            {role === "lecturer"
                              ? (item.enrolledCount ?? NOT_AVAILABLE)
                              : (item.lecturer ?? NOT_AVAILABLE)}
                            {role === "admin" && <small>{item.enrolledCount ?? "–"} enrolled</small>}
                          </td>
                          <td>
                            <span className={clashingIds.has(item.id) ? "table-status clash" : "table-status ok"}>
                              {clashingIds.has(item.id) ? "Clash" : "OK"}
                            </span>
                          </td>
                        </tr>
                      )),
                  )}
                </tbody>
              </table>
            </div>
          )}

          {status === "ready" && records.length > 0 && viewMode === "week" && (
            <div className="week-overview">
              {WEEKDAYS.map((day) => {
                const classes = records
                  .filter((item) => item.day === day.id)
                  .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
                return (
                  <div className="overview-day" key={day.id}>
                    <header>
                      <strong>{day.label}</strong>
                      <span>
                        {classes.length} {classes.length === 1 ? "class" : "classes"}
                      </span>
                    </header>
                    {classes.length ? (
                      classes.map((item) => (
                        <ClassCard
                          item={item}
                          compact
                          clashing={clashingIds.has(item.id)}
                          onOpen={setSelectedClass}
                          key={item.id}
                        />
                      ))
                    ) : (
                      <p>No classes scheduled.</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {status === "ready" && records.length > 0 && viewMode === "cards" && (
            <div className="daily-schedule">
              <div className="daily-label">
                <span>{WEEKDAYS.find((day) => day.id === selectedDay)?.label}</span>
                <small>
                  {dayRecords.length} {dayRecords.length === 1 ? "class" : "classes"}
                </small>
              </div>
              {dayRecords.length ? (
                dayRecords.map((item) => (
                  <ClassCard
                    item={item}
                    clashing={clashingIds.has(item.id)}
                    onOpen={setSelectedClass}
                    key={item.id}
                  />
                ))
              ) : (
                <EmptyState
                  title="No classes scheduled for this day"
                  description="Choose another weekday or view the full week."
                  icon={<Icon name="calendar" />}
                  action={
                    <SecondaryButton type="button" onClick={() => setViewMode("week")}>
                      View full week
                    </SecondaryButton>
                  }
                />
              )}
            </div>
          )}
        </section>

        {status === "ready" && baseRecords.length > 0 && (
          <>
            <section className="alerts-section" aria-labelledby="alerts-heading">
              <div className="section-heading">
                <div>
                  <h2 id="alerts-heading">Timetable Alerts</h2>
                  <p>Automatic schedule conflict checks.</p>
                </div>
              </div>
              {skippedCount > 0 && (
                <div className="data-warning" role="status">
                  <Icon name="warning" />
                  <span>
                    {skippedCount} {skippedCount === 1 ? "class has" : "classes have"} an incomplete day or
                    time in the timetable data and {skippedCount === 1 ? "was" : "were"} left out of the
                    clash check.
                  </span>
                </div>
              )}
              {facultyReport ? (
                facultyReport.all.length ? (
                  <>
                    <h3 className="clash-group-title">
                      Room Double-Bookings ({facultyReport.roomDoubleBookings.length})
                    </h3>
                    {facultyReport.roomDoubleBookings.length ? (
                      facultyReport.roomDoubleBookings.map(renderClash)
                    ) : (
                      <p className="clash-group-empty">No room is booked twice at the same time.</p>
                    )}
                    <h3 className="clash-group-title">Lecturer Clashes ({facultyReport.lecturerClashes.length})</h3>
                    {facultyReport.lecturerClashes.length ? (
                      facultyReport.lecturerClashes.map(renderClash)
                    ) : (
                      <p className="clash-group-empty">No lecturer is scheduled in two places at once.</p>
                    )}
                  </>
                ) : (
                  <div className="no-clash">
                    <span>✓</span>
                    <div>
                      <strong>No timetable clashes detected</strong>
                      <small>No room double-bookings or lecturer clashes in this semester.</small>
                    </div>
                  </div>
                )
              ) : clashes.length ? (
                clashes.map(renderClash)
              ) : (
                <div className="no-clash">
                  <span>✓</span>
                  <div>
                    <strong>No timetable clashes detected</strong>
                    <small>All scheduled class times are clear.</small>
                  </div>
                </div>
              )}
            </section>

            <section className="summary-section" aria-labelledby="summary-heading">
              <div className="section-heading">
                <div>
                  <h2 id="summary-heading">Weekly Summary</h2>
                  <p>
                    {searchQuery.trim()
                      ? "Calculated from the full timetable, not only search results."
                      : "Calculated from this timetable."}
                  </p>
                </div>
              </div>
              <div className="summary-grid">
                <article>
                  <span>
                    <Icon name="door" />
                  </span>
                  <strong>{summary.courses}</strong>
                  <small>Total courses</small>
                </article>
                <article>
                  <span>
                    <Icon name="calendar" />
                  </span>
                  <strong>{summary.classes}</strong>
                  <small>Classes this week</small>
                </article>
                <article>
                  <span>
                    <Icon name="clock" />
                  </span>
                  <strong>{Number(summary.contactHours.toFixed(1))}h</strong>
                  <small>Contact hours</small>
                </article>
                <article>
                  <span>
                    <Icon name="calendar" />
                  </span>
                  <strong>{summary.freeDays}</strong>
                  <small>Free days</small>
                </article>
              </div>
            </section>
          </>
        )}
      </div>

      <BottomNavigation
        activeItem="timetable"
        allowedItems={navigationForRole(role)}
        onNavigate={(item) => {
          if (item !== "timetable") onNavigate(item);
        }}
        onLogout={onLogout}
      />

      {selectedClass && (
        <div className="detail-backdrop" role="presentation" onClick={() => setSelectedClass(null)}>
          <section
            className="class-detail"
            role="dialog"
            aria-modal="true"
            aria-labelledby="class-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="sheet-handle" />
            <button
              type="button"
              className="detail-close"
              aria-label="Close class details"
              onClick={() => setSelectedClass(null)}
            >
              <Icon name="x" />
            </button>
            <div className={`detail-course course-${selectedClass.color}`}>
              <small>{selectedClass.classType ?? "Class"}</small>
              <h2 id="class-detail-title">{selectedClass.courseCode}</h2>
              <p>{selectedClass.courseName}</p>
            </div>
            <dl>
              <div>
                <dt>
                  <Icon name="clock" /> Time
                </dt>
                <dd>
                  {WEEKDAYS.find((day) => day.id === selectedClass.day)?.label},{" "}
                  {formatTime(selectedClass.startTime)} – {formatTime(selectedClass.endTime)}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="pin" /> Classroom
                </dt>
                <dd>
                  {selectedClass.room
                    ? [selectedClass.room, selectedClass.roomName, selectedClass.buildingBlock && `Block ${selectedClass.buildingBlock}`]
                        .filter(Boolean)
                        .join(" · ")
                    : NOT_AVAILABLE}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="user" /> Lecturer
                </dt>
                <dd>
                  {selectedClass.lecturers?.length
                    ? selectedClass.lecturers.map((lecturer) => lecturer.name).join(", ")
                    : (selectedClass.lecturer ?? NOT_AVAILABLE)}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="grid" /> Section
                </dt>
                <dd>{selectedClass.sectionNumber ?? NOT_AVAILABLE}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="calendar" /> Credit hours
                </dt>
                <dd>{selectedClass.creditHours ?? NOT_AVAILABLE}</dd>
              </div>
              {role !== "student" && (
                <div>
                  <dt>
                    <Icon name="user" /> Enrolled count
                  </dt>
                  <dd>{selectedClass.enrolledCount ?? NOT_AVAILABLE}</dd>
                </div>
              )}
            </dl>
            {clashingIds.has(selectedClass.id) && (
              <p className="detail-clash-note">
                This class overlaps with another class. See Timetable Alerts.
              </p>
            )}
          </section>
        </div>
      )}

      {toast && (
        <div className="app-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
