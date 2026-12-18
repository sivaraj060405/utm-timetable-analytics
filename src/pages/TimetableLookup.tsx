/**
 * UC10 View Venue Timetable and UC11 View Other User's Timetable.
 * Follows UTM TTMS: anyone signed in can look up a lecturer or a venue;
 * only the Administrator can look up a student.
 */
import { useMemo, useState } from "react";
import { BottomNavigation, EmptyState, SecondaryButton, ThemeToggle, type NavigationItem } from "../components/ui";
import { navigationForRole } from "../auth/rbac";
import { useActiveSession } from "../auth/SessionContext";
import {
  usePeople,
  usePersonTimetable,
  useRoomData,
  useSemesterSelection,
  useVenueTimetable,
} from "../controllers/dataController";
import { NOT_AVAILABLE } from "../controllers/mappers";
import { describeOverlap } from "../controllers/timetableController";
import type { TimetableClass, Weekday } from "../types/timetable";
import { detectClashes, formatTime, getSummary, timeToMinutes, WEEKDAYS } from "../utils/timetable";
import { ClassCard, Icon, SkeletonSchedule } from "./TimetableDashboard";

export type LookupMode = "lecturer" | "venue" | "student";

/** semesterId: open on this semester (for example the one chosen on the Rooms tab). */
export type LookupTarget = { mode: LookupMode; id?: string; semesterId?: string };

type TimetableLookupProps = {
  initial?: LookupTarget;
  onBack: () => void;
  onNavigate: (screen: NavigationItem) => void;
  onLogout: () => void;
};

const MODE_LABEL: Record<LookupMode, string> = { lecturer: "Lecturer", venue: "Venue", student: "Student" };

type Choice = { id: string; title: string; detail: string };

export default function TimetableLookup({ initial, onBack, onNavigate, onLogout }: TimetableLookupProps) {
  const { session, principal } = useActiveSession();
  const role = principal.role;
  const modes: LookupMode[] = role === "admin" ? ["lecturer", "venue", "student"] : ["lecturer", "venue"];
  const [mode, setMode] = useState<LookupMode>(initial && modes.includes(initial.mode) ? initial.mode : "lecturer");
  const [selectedId, setSelectedId] = useState<string | null>(initial?.id ?? null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"day" | "week">("week");
  const [day, setDay] = useState<Weekday>("monday");
  const [openClass, setOpenClass] = useState<TimetableClass | null>(null);

  const { options: semesters, semesterId, setSemesterId } = useSemesterSelection(session, initial?.semesterId ?? null);
  const people = usePeople(session, mode === "venue" ? null : mode);
  const rooms = useRoomData(session, mode === "venue" ? semesterId : null);
  const person = usePersonTimetable(session, mode !== "venue" ? selectedId : null, semesterId);
  const venue = useVenueTimetable(session, mode === "venue" ? selectedId : null, semesterId);
  const result = mode === "venue" ? venue : person;

  const choices: Choice[] = useMemo(() => {
    if (mode === "venue") {
      return (rooms.data?.rooms ?? []).map((room) => ({
        id: room.id,
        title: `${room.id} · ${room.name}`,
        detail: `Block ${room.building} · ${room.type}${room.capacity ? ` · ${room.capacity} seats` : ""}`,
      }));
    }
    return (people.data ?? []).map((p) => ({ id: p.userId, title: p.fullName, detail: p.utmId ? `${MODE_LABEL[mode]} · ${p.utmId}` : MODE_LABEL[mode] }));
  }, [mode, people.data, rooms.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? choices.filter((c) => `${c.title} ${c.detail}`.toLowerCase().includes(q)) : choices;
  }, [choices, query]);

  const classes = useMemo(() => result.data?.classes ?? [], [result.data]);
  const clashes = useMemo(() => detectClashes(classes, mode === "venue" ? "faculty" : "personal"), [classes, mode]);
  const clashingIds = useMemo(() => new Set(clashes.flatMap((c) => [c.first.id, c.second.id])), [clashes]);
  const summary = useMemo(() => getSummary(classes), [classes]);
  const byDay = (d: Weekday) =>
    classes.filter((c) => c.day === d).sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const listLoading = mode === "venue" ? rooms.status === "loading" : people.status === "loading";
  const listError = mode === "venue" ? rooms.error : people.error;

  function changeMode(next: LookupMode) {
    setMode(next);
    setSelectedId(null);
    setQuery("");
    setOpenClass(null);
  }

  function renderDay(d: Weekday) {
    const items = byDay(d);
    const label = WEEKDAYS.find((w) => w.id === d)?.label ?? d;
    return (
      <div className="lookup-day" key={d}>
        <div className="daily-label">
          <strong>{label}</strong>
          <span>{items.length === 1 ? "1 class" : `${items.length} classes`}</span>
        </div>
        {items.length ? (
          items.map((item) => (
            <ClassCard key={item.id} item={item} clashing={clashingIds.has(item.id)} onOpen={setOpenClass} />
          ))
        ) : (
          <p className="lookup-free">No classes scheduled.</p>
        )}
      </div>
    );
  }

  return (
    <main className="app-shell dashboard-shell">
      <header className="dashboard-header">
        <div className="dashboard-topbar">
          <button type="button" className="lookup-back" onClick={onBack} aria-label="Back to my timetable">
            ‹ Back
          </button>
          <div className="header-actions">
            <ThemeToggle />
          </div>
        </div>
        <div className="page-intro">
          <div>
            <p>TIMETABLE LOOKUP</p>
            <h1>{selectedId && result.data ? result.data.title : "Find a Timetable"}</h1>
            <span>
              {selectedId && result.data
                ? result.data.subtitle
                : role === "admin"
                  ? "View any lecturer's, venue's or student's weekly timetable."
                  : "View a lecturer's or a venue's weekly timetable."}
            </span>
          </div>
        </div>
      </header>

      <div className="dashboard-content">
        <div className="view-switcher lookup-modes" role="group" aria-label="Look up by">
          {modes.map((m) => (
            <button key={m} type="button" className={mode === m ? "active" : ""} aria-pressed={mode === m} onClick={() => changeMode(m)}>
              <Icon name={m === "venue" ? "door" : "user"} />
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        <section className="semester-card" aria-labelledby="lookup-semester">
          <span className="semester-icon">
            <Icon name="calendar" />
          </span>
          <label>
            <span id="lookup-semester">Academic semester</span>
            <strong>{semesters.find((s) => s.id === semesterId)?.label ?? "Loading semesters…"}</strong>
          </label>
          <select
            value={semesterId ?? ""}
            onChange={(event) => setSemesterId(event.target.value)}
            aria-label="Select academic semester"
            disabled={!semesters.length}
          >
            {semesters.map((s) => (
              <option value={s.id} key={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </section>

        {!selectedId && (
          <section className="schedule-section" aria-labelledby="lookup-list-heading">
            <div className="section-heading">
              <div>
                <h2 id="lookup-list-heading">Choose a {MODE_LABEL[mode].toLowerCase()}</h2>
                <p>{mode === "venue" ? "Every lecture room, laboratory and tutorial room in N28 and N28A." : "Search by name or UTM ID."}</p>
              </div>
            </div>
            <label className="timetable-search">
              <span>{mode === "venue" ? "Search venues by code or name" : `Search ${MODE_LABEL[mode].toLowerCase()}s by name or UTM ID`}</span>
              <div>
                <Icon name="search" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={mode === "venue" ? "e.g. BK1 or Makmal" : mode === "student" ? "e.g. A16CS4016" : "e.g. Suhaimi"}
                />
                {query && (
                  <button type="button" onClick={() => setQuery("")}>
                    Clear
                  </button>
                )}
              </div>
            </label>
            {listLoading && <SkeletonSchedule />}
            {!listLoading && listError && (
              <div className="schedule-state error-state">
                <strong>Could not load the list</strong>
                <p>{listError}</p>
              </div>
            )}
            {!listLoading && !listError && (
              <ul className="lookup-results" aria-label={`${MODE_LABEL[mode]} results`}>
                {filtered.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setSelectedId(c.id)}>
                      <span>
                        <strong>{c.title}</strong>
                        <small>{c.detail}</small>
                      </span>
                      <span aria-hidden="true">›</span>
                    </button>
                  </li>
                ))}
                {!filtered.length && <li className="lookup-none">No {MODE_LABEL[mode].toLowerCase()} matches “{query}”.</li>}
              </ul>
            )}
          </section>
        )}

        {selectedId && (
          <section className="schedule-section" aria-labelledby="lookup-week-heading">
            <div className="section-heading">
              <div>
                <h2 id="lookup-week-heading">Weekly Timetable</h2>
                <p>{mode === "venue" ? "Classes held in this venue, Monday to Friday." : "Classes from Monday to Friday."}</p>
              </div>
              <div className="view-switcher" role="group" aria-label="Timetable view">
                {(["week", "day"] as const).map((v) => (
                  <button key={v} type="button" className={view === v ? "active" : ""} aria-pressed={view === v} onClick={() => setView(v)}>
                    <Icon name={v === "week" ? "chart" : "calendar"} />
                    {v === "week" ? "Week" : "Day"}
                  </button>
                ))}
              </div>
            </div>
            <SecondaryButton type="button" className="lookup-change" onClick={() => setSelectedId(null)}>
              Choose another {MODE_LABEL[mode].toLowerCase()}
            </SecondaryButton>

            {result.status === "loading" && <SkeletonSchedule />}
            {(result.status === "error" || result.status === "expired") && (
              <div className="schedule-state error-state" role="alert">
                <strong>{result.status === "expired" ? "Your session has expired" : "This timetable is not available"}</strong>
                <p>{result.error}</p>
                {result.status === "error" && (
                  <SecondaryButton type="button" onClick={result.reload}>
                    Try again
                  </SecondaryButton>
                )}
              </div>
            )}
            {result.status === "ready" && result.data && (
              <>
                <div className="summary-grid lookup-summary">
                  <article>
                    <span>
                      <Icon name="calendar" />
                    </span>
                    <strong>{summary.classes}</strong>
                    <small>Classes per week</small>
                  </article>
                  <article>
                    <span>
                      <Icon name="clock" />
                    </span>
                    <strong>{Number(summary.contactHours.toFixed(1))}h</strong>
                    <small>{mode === "venue" ? "Hours booked" : "Contact hours"}</small>
                  </article>
                  <article>
                    <span>
                      <Icon name="door" />
                    </span>
                    <strong>{summary.courses}</strong>
                    <small>Courses</small>
                  </article>
                  <article>
                    <span>
                      <Icon name="calendar" />
                    </span>
                    <strong>{summary.freeDays}</strong>
                    <small>{mode === "venue" ? "Days unused" : "Free days"}</small>
                  </article>
                </div>

                {clashes.length > 0 && (
                  <div className="data-warning lookup-clash" role="status">
                    <strong>{mode === "venue" ? "Double booking in this venue" : "Timetable clash"}</strong>
                    {clashes.map((c) => (
                      <span key={c.id}>
                        {c.first.courseCode}-{c.first.sectionNumber} and {c.second.courseCode}-{c.second.sectionNumber}: {describeOverlap(c)}.
                      </span>
                    ))}
                  </div>
                )}

                {!classes.length ? (
                  <EmptyState title="No classes this semester" description="Nothing is scheduled for this selection. Try the other semester." />
                ) : view === "week" ? (
                  WEEKDAYS.map((w) => renderDay(w.id))
                ) : (
                  <>
                    <div className="day-selector" role="tablist" aria-label="Weekday">
                      {WEEKDAYS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          role="tab"
                          aria-selected={day === w.id}
                          className={day === w.id ? "active" : ""}
                          onClick={() => setDay(w.id)}
                        >
                          <span>{w.short.slice(0, 1)}</span>
                          <small>{w.short}</small>
                          <i className="day-count">{byDay(w.id).length}</i>
                        </button>
                      ))}
                    </div>
                    {renderDay(day)}
                  </>
                )}
              </>
            )}
          </section>
        )}
      </div>

      <BottomNavigation
        activeItem="timetable"
        allowedItems={navigationForRole(role)}
        onNavigate={(item) => (item === "timetable" ? onBack() : onNavigate(item))}
        onLogout={onLogout}
      />

      {openClass && (
        <div className="detail-backdrop" role="presentation" onClick={() => setOpenClass(null)}>
          <section
            className="class-detail"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lookup-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="sheet-handle" />
            <button type="button" className="detail-close" aria-label="Close class details" onClick={() => setOpenClass(null)}>
              <Icon name="x" />
            </button>
            <div className={`detail-course course-${openClass.color}`}>
              <small>{openClass.classType ?? "Class"}</small>
              <h2 id="lookup-detail-title">{openClass.courseCode}</h2>
              <p>{openClass.courseName}</p>
            </div>
            <dl>
              <div>
                <dt>
                  <Icon name="clock" /> Time
                </dt>
                <dd>
                  {WEEKDAYS.find((w) => w.id === openClass.day)?.label}, {formatTime(openClass.startTime)} – {formatTime(openClass.endTime)}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="pin" /> Classroom
                </dt>
                <dd>
                  {openClass.room
                    ? [openClass.room, openClass.roomName, openClass.buildingBlock && `Block ${openClass.buildingBlock}`].filter(Boolean).join(" · ")
                    : NOT_AVAILABLE}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="user" /> Lecturer
                </dt>
                <dd>{openClass.lecturer ?? NOT_AVAILABLE}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="grid" /> Section
                </dt>
                <dd>{openClass.sectionNumber ?? NOT_AVAILABLE}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </main>
  );
}
