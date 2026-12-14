import { useEffect, useMemo, useState } from "react";
import {
  BottomNavigation,
  EmptyState,
  SecondaryButton,
  ThemeToggle,
  type NavigationItem,
} from "../components/ui";
import AlertBell from "../components/AlertBell";
import { navigationForRole } from "../auth/rbac";
import { useActiveSession } from "../auth/SessionContext";
import GoogleChart from "../components/charts/GoogleChart";
import { useSemesterSelection, useTimetable } from "../controllers/dataController";
import { analyzeTimetable, calculateLecturerWorkload } from "../controllers/timetableController";
import type { Weekday } from "../types/timetable";
import {
  calculateDailyWorkload,
  calculateFreeTimeGaps,
  findBusiestDays,
  formatDuration,
  getCourseDistribution,
  getFreeTimeSummary,
} from "../utils/analytics";
import { formatTime, timeToMinutes, WEEKDAYS } from "../utils/timetable";
import { useTheme } from "../theme";

type AnalyticsDashboardProps = {
  onNavigate: (screen: NavigationItem) => void;
  onLogout: () => void;
};

type AnalyticsIcon =
  | "bell"
  | "calendar"
  | "chart"
  | "clock"
  | "logout"
  | "rooms"
  | "spark"
  | "user";

function Icon({ name }: { name: AnalyticsIcon }) {
  const paths: Record<AnalyticsIcon, React.ReactNode> = {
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
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
      </>
    ),
    rooms: (
      <>
        <path d="M4 21V5a2 2 0 0 1 2-2h9v18M15 8h5v13M2 21h20" />
        <path d="M8 7h3M8 11h3M8 15h3" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 1.3 4.2L17.5 9l-4.2 1.8L12 15l-1.3-4.2L6.5 9l4.2-1.8L12 3Z" />
        <path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 21c.5-4.5 2.8-6.5 7-6.5s6.5 2 7 6.5" />
      </>
    ),
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function AnalyticsDashboard({ onNavigate, onLogout }: AnalyticsDashboardProps) {
  const { theme } = useTheme();
  const { session, principal } = useActiveSession();
  const role = principal.role;
  const isFaculty = role === "admin";
  const { semesters: semesterState, options: semesters, semesterId, selected, setSemesterId, defaultId } =
    useSemesterSelection(session);
  const timetable = useTimetable(session, semesterId);
  const [courseFilter, setCourseFilter] = useState("all");
  const [weekday, setWeekday] = useState<"all" | Weekday>("all");
  const [week, setWeek] = useState("1");
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const loading = semesterState.status === "loading" || timetable.status === "loading";
  const loadError =
    semesterState.status === "error" || semesterState.status === "expired"
      ? semesterState
      : timetable.status === "error" || timetable.status === "expired"
        ? timetable
        : null;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Memoised so downstream memos (and the Google Charts fed by them) keep stable
  // references between renders.
  const semesterRecords = useMemo(() => timetable.data?.classes ?? [], [timetable.data]);
  const courseOptions = useMemo(
    () =>
      [...new Map(semesterRecords.map((item) => [item.courseCode, item.courseName])).entries()]
        .map(([code, name]) => ({ code, name }))
        .sort((first, second) => first.code.localeCompare(second.code)),
    [semesterRecords],
  );
  const activeCourse = courseOptions.some((course) => course.code === courseFilter)
    ? courseFilter
    : "all";
  const records = useMemo(
    () =>
      semesterRecords.filter(
        (item) =>
          (weekday === "all" || item.day === weekday) &&
          (activeCourse === "all" || item.courseCode === activeCourse),
      ),
    [activeCourse, semesterRecords, weekday],
  );
  const uniqueRecords = useMemo(
    () => [...new Map(records.map((item) => [item.id, item])).values()],
    [records],
  );
  const workload = useMemo(() => calculateDailyWorkload(uniqueRecords), [uniqueRecords]);
  const analysis = useMemo(() => analyzeTimetable(uniqueRecords), [uniqueRecords]);
  const busiest = useMemo(() => findBusiestDays(workload), [workload]);
  const gaps = useMemo(() => calculateFreeTimeGaps(uniqueRecords), [uniqueRecords]);
  const freeTime = useMemo(() => getFreeTimeSummary(gaps), [gaps]);
  const courses = useMemo(() => getCourseDistribution(uniqueRecords), [uniqueRecords]);
  const lecturerLoad = useMemo(
    () => (isFaculty ? calculateLecturerWorkload(uniqueRecords) : []),
    [isFaculty, uniqueRecords],
  );
  const highestLoad = lecturerLoad[0]?.minutes ?? 0;
  const lecturerChartData = useMemo(
    () => [
      ["Lecturer", "Teaching hours", { role: "style" }, { role: "tooltip" }],
      ...lecturerLoad.map((item) => [
        item.name.replace(/^(Dr\.|Prof\.|Ts\.)\s*/, ""),
        Number((item.minutes / 60).toFixed(1)),
        item.minutes === highestLoad && highestLoad > 0 ? "#103563" : "#76A7D6",
        `${item.name}: ${formatDuration(item.minutes)} across ${item.sections} ${item.sections === 1 ? "section" : "sections"}`,
      ]),
    ],
    [highestLoad, lecturerLoad],
  );
  const skippedDays = useMemo(
    () =>
      WEEKDAYS.filter((day) => uniqueRecords.filter((item) => item.day === day.id).length < 2).map(
        (day) => day.label,
      ),
    [uniqueRecords],
  );
  const totalMinutes = workload.reduce((sum, item) => sum + item.minutes, 0);
  const activeDayCount = workload.filter((item) => item.classCount > 0).length;
  const displayName = principal.displayName;
  const subject = isFaculty ? "The faculty timetable" : "Your timetable";
  const activeWorkload = workload.filter((item) => item.classCount > 0);
  const lightestMinutes = activeWorkload.length
    ? Math.min(...activeWorkload.map((item) => item.minutes))
    : 0;
  const lightestDays = activeWorkload.filter((item) => item.minutes === lightestMinutes);

  const columnData = useMemo(
    () => [
      ["Day", "Classes", { role: "style" }, { role: "tooltip" }],
      ...workload.map((item) => [
        item.label.slice(0, 3),
        item.classCount,
        item.minutes === busiest.minutes && item.minutes > 0 ? "#103563" : "#76A7D6",
        `${item.label}: ${item.classCount} ${item.classCount === 1 ? "class" : "classes"} (${formatDuration(item.minutes)})`,
      ]),
    ],
    [busiest.minutes, workload],
  );

  const pieData = useMemo(
    () => [["Course", "Sessions"], ...courses.map((course) => [course.name, course.count])],
    [courses],
  );

  const chartText = theme === "dark" ? "#CBD7E5" : "#64788E";
  const chartGrid = theme === "dark" ? "#34465B" : "#E8EEF4";
  const columnOptions = useMemo(
    () => ({
      backgroundColor: "transparent",
      chartArea: { left: 35, top: 18, width: "84%", height: "68%" },
      colors: ["#2563A6"],
      fontName: "Inter",
      legend: { position: "none" },
      hAxis: {
        textStyle: { color: chartText, fontSize: 9 },
        baselineColor: chartGrid,
      },
      vAxis: {
        minValue: 0,
        format: "0",
        gridlines: { color: chartGrid, count: 4 },
        baselineColor: chartGrid,
        textStyle: { color: chartText, fontSize: 8 },
      },
      tooltip: { textStyle: { fontName: "Inter", fontSize: 10 } },
      animation: { startup: true, duration: 350, easing: "out" },
    }),
    [chartGrid, chartText],
  );

  const pieOptions = useMemo(
    () => ({
      backgroundColor: "transparent",
      chartArea: { left: 4, top: 10, width: "96%", height: "76%" },
      colors: ["#103563", "#2563A6", "#4D83BB", "#76A7D6", "#9BC3E6", "#55728F"],
      fontName: "Inter",
      pieHole: 0.43,
      pieSliceText: "percentage",
      pieSliceTextStyle: { color: "#FFFFFF", fontSize: 8 },
      legend: {
        position: "bottom",
        alignment: "center",
        textStyle: { color: chartText, fontSize: 8 },
        maxLines: 3,
      },
      tooltip: { text: "both", textStyle: { fontName: "Inter", fontSize: 10 } },
    }),
    [chartText],
  );

  function updateFilter(action: () => void) {
    action();
  }

  const barOptions = useMemo(
    () => ({
      backgroundColor: "transparent",
      chartArea: { left: 90, top: 10, width: "68%", height: "82%" },
      fontName: "Inter",
      legend: { position: "none" },
      hAxis: {
        minValue: 0,
        format: "0",
        title: "Hours per week",
        titleTextStyle: { color: chartText, fontSize: 9, italic: false },
        gridlines: { color: chartGrid, count: 4 },
        baselineColor: chartGrid,
        textStyle: { color: chartText, fontSize: 8 },
      },
      vAxis: { textStyle: { color: chartText, fontSize: 9 } },
      tooltip: { textStyle: { fontName: "Inter", fontSize: 10 } },
    }),
    [chartGrid, chartText],
  );

  const countLabel = (count: number) =>
    isFaculty ? (count === 1 ? "session" : "sessions") : count === 1 ? "class" : "classes";
  const busiestDescription =
    busiest.days.length > 1
      ? `${busiest.days.map((item) => item.label).join(" and ")} are tied at ${formatDuration(busiest.minutes)} each.`
      : `${busiest.days[0]?.label ?? "No day"} is ${isFaculty ? "the faculty's" : "your"} busiest day, with ${formatDuration(busiest.minutes)} across ${busiest.days[0]?.classCount ?? 0} ${countLabel(busiest.days[0]?.classCount ?? 0)}.`;

  return (
    <main className="app-shell dashboard-shell analytics-shell">
      <header className="dashboard-header analytics-header">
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
            <AlertBell onActivate={(message) => setToast(message)} />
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
        <div className="page-intro analytics-intro">
          <div>
            <p>{role === "admin" ? "FACULTY WORKLOAD OVERVIEW" : "ACADEMIC WORKLOAD OVERVIEW"}</p>
            <h1>{role === "admin" ? "Faculty Analytics" : "Timetable Analytics"}</h1>
            <span>
              {role === "admin"
                ? "Review workload and scheduling patterns across the faculty."
                : role === "lecturer"
                  ? "Understand your assigned teaching workload and schedule."
                  : "Understand your workload and make better use of your time."}
            </span>
          </div>
        </div>
        <span className="current-semester">
          <Icon name="calendar" />
          {selected ? `${selected.session} · Semester ${selected.semester === 1 ? "I" : "II"}` : "Loading…"}
        </span>
      </header>

      <div className="dashboard-content analytics-content">
        <section className="analytics-filters" aria-labelledby="filter-heading">
          <div className="filter-title">
            <span>
              <Icon name="chart" />
            </span>
            <div>
              <h2 id="filter-heading">Analytics Filters</h2>
              <p>Refine every insight and chart below.</p>
            </div>
          </div>
          <div className="filter-grid">
            <label>
              <span>Academic Semester</span>
              <select
                value={semesterId ?? ""}
                onChange={(event) => updateFilter(() => setSemesterId(event.target.value))}
                disabled={!semesters.length}
              >
                {semesters.map((semester) => (
                  <option value={semester.id} key={semester.id}>
                    {semester.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Academic Week</span>
              <select value={week} onChange={(event) => setWeek(event.target.value)}>
                {Array.from({ length: 14 }, (_, index) => String(index + 1)).map((value) => (
                  <option value={value} key={value}>
                    Week {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Course</span>
              <select
                value={activeCourse}
                onChange={(event) => updateFilter(() => setCourseFilter(event.target.value))}
                disabled={!courseOptions.length}
              >
                <option value="all">All courses</option>
                {courseOptions.map((course) => (
                  <option value={course.code} key={course.code} title={course.name}>
                    {course.code}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Weekday</span>
              <select
                value={weekday}
                onChange={(event) =>
                  updateFilter(() => setWeekday(event.target.value as "all" | Weekday))
                }
              >
                <option value="all">All weekdays</option>
                {WEEKDAYS.map((day) => (
                  <option value={day.id} key={day.id}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="filter-note">
            Classes repeat every teaching week, so Week {week} shows the same weekly pattern as the
            other weeks of the semester.
          </p>
        </section>

        {loading ? (
          <div className="analytics-loading" aria-label="Loading analytics">
            <span />
            <span />
            <span />
          </div>
        ) : loadError ? (
          <EmptyState
            title={loadError.status === "expired" ? "Your session has expired" : "Unable to load analytics"}
            description={loadError.error || "Please check your connection and try again."}
            icon={<Icon name="chart" />}
            action={
              loadError.status === "expired" ? (
                <SecondaryButton type="button" onClick={onLogout}>
                  Return to login
                </SecondaryButton>
              ) : (
                <SecondaryButton type="button" onClick={loadError.reload}>
                  Retry
                </SecondaryButton>
              )
            }
          />
        ) : uniqueRecords.length === 0 ? (
          <EmptyState
            title="No classes to analyse"
            description="No timetable records match this semester and filter selection, so all values are zero."
            icon={<Icon name="chart" />}
            action={
              <SecondaryButton
                type="button"
                onClick={() =>
                  updateFilter(() => {
                    if (defaultId) setSemesterId(defaultId);
                    setCourseFilter("all");
                    setWeekday("all");
                  })
                }
              >
                Clear Filters
              </SecondaryButton>
            }
          />
        ) : (
          <>
            <section className="total-classes-card">
              <span className="total-icon">
                <Icon name="calendar" />
              </span>
              <div>
                <small>{isFaculty ? "Faculty Sessions per Week" : "Total Classes per Week"}</small>
                <strong>{uniqueRecords.length}</strong>
                <p>
                  {weekday === "all"
                    ? "Scheduled sessions across Monday to Friday"
                    : `Scheduled sessions on ${WEEKDAYS.find((day) => day.id === weekday)?.label}`}
                  {activeCourse !== "all" ? ` · ${activeCourse}` : ""}
                </p>
              </div>
              <span className="week-chip">
                {weekday === "all" ? "MON–FRI" : WEEKDAYS.find((day) => day.id === weekday)?.short}
              </span>
            </section>

            <section className="kpi-row" aria-label="Workload summary">
              <article>
                <small>Total classes</small>
                <strong>{analysis.totalClasses}</strong>
                <span>Per teaching week</span>
              </article>
              <article>
                <small>Contact hours</small>
                <strong>{formatDuration(analysis.contactMinutes)}</strong>
                <span>Per teaching week</span>
              </article>
              <article className="busiest">
                <small>Busiest day</small>
                <strong>{analysis.busiestLabel}</strong>
                <span>
                  {analysis.busiestDays.length > 1 ? "Tied" : formatDuration(analysis.busiestDays[0]?.minutes ?? 0)}
                </span>
              </article>
            </section>

            <section className="analytics-section" aria-labelledby="workload-heading">
              <div className="section-heading">
                <div>
                  <h2 id="workload-heading">Daily Workload</h2>
                  <p>Sessions and scheduled contact hours.</p>
                </div>
              </div>
              <div className="workload-strip">
                {workload.map((item) => (
                  <article
                    key={item.day}
                    className={
                      item.minutes === busiest.minutes && item.minutes > 0 ? "busiest" : ""
                    }
                  >
                    <small>{item.label.slice(0, 3)}</small>
                    <strong>{formatDuration(item.minutes)}</strong>
                    <span>
                      {item.classCount} {item.classCount === 1 ? "class" : "classes"}
                    </span>
                  </article>
                ))}
              </div>
            </section>

            <section className="busiest-card">
              <span className="insight-icon">
                <Icon name="spark" />
              </span>
              <div>
                <small>{isFaculty ? "Busiest Faculty Day" : "Your Busiest Day"}</small>
                <h2>
                  {busiest.days.length > 1
                    ? busiest.days.map((item) => item.label).join(" & ")
                    : busiest.days[0]?.label}
                </h2>
                <p>{busiestDescription}</p>
              </div>
              <strong>{formatDuration(busiest.minutes)}</strong>
            </section>

            {isFaculty ? (
              <section
                className="analytics-section free-time-section"
                aria-labelledby="lecturer-load-heading"
              >
                <div className="section-heading">
                  <div>
                    <h2 id="lecturer-load-heading">Lecturer Teaching Load</h2>
                    <p>
                      Scheduled sessions and hours per lecturer. Co-taught sessions count for each.
                    </p>
                  </div>
                </div>
                <div className="free-stats">
                  <article>
                    <small>Lecturers</small>
                    <strong>{lecturerLoad.length}</strong>
                    <span>With scheduled sessions</span>
                  </article>
                  <article>
                    <small>Highest load</small>
                    <strong>
                      {lecturerLoad[0] ? formatDuration(lecturerLoad[0].minutes) : "None"}
                    </strong>
                    <span>{lecturerLoad[0]?.name ?? "No lecturer data"}</span>
                  </article>
                  <article>
                    <small>Average load</small>
                    <strong>
                      {lecturerLoad.length
                        ? formatDuration(
                            Math.round(
                              lecturerLoad.reduce((sum, item) => sum + item.minutes, 0) /
                                lecturerLoad.length,
                            ),
                          )
                        : "None"}
                    </strong>
                    <span>Per lecturer</span>
                  </article>
                </div>
                {lecturerLoad.length ? (
                  <>
                    <div className="chart-card-inner" aria-labelledby="lecturer-chart-heading">
                      <h3 id="lecturer-chart-heading" className="chart-subheading">
                        Faculty Workload Comparison
                      </h3>
                      <GoogleChart
                        type="BarChart"
                        data={lecturerChartData}
                        options={barOptions}
                        empty={!lecturerLoad.length}
                        label="Faculty workload comparison by lecturer"
                      />
                      <div className="chart-key">
                        <span>
                          <i className="navy" /> Highest load
                        </span>
                        <span>
                          <i /> Other lecturers
                        </span>
                      </div>
                    </div>
                    <div className="timetable-table-wrap" role="region" aria-label="Lecturer workload table" tabIndex={0}>
                      <table className="timetable-table workload-table">
                        <thead>
                          <tr>
                            <th scope="col">Lecturer</th>
                            <th scope="col">Sections</th>
                            <th scope="col">Classes</th>
                            <th scope="col">Hours</th>
                            <th scope="col">Courses</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lecturerLoad.map((item) => (
                            <tr key={item.id} className={item.minutes === highestLoad ? "highlight" : ""}>
                              <td>
                                <strong>{item.name}</strong>
                              </td>
                              <td>{item.sections}</td>
                              <td>{item.sessions}</td>
                              <td>{formatDuration(item.minutes)}</td>
                              <td>
                                <small>{item.courses.join(", ")}</small>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="analytics-inline-empty">
                    No lecturer assignments are recorded for this selection.
                  </div>
                )}
              </section>
            ) : (
              <section
                className="analytics-section free-time-section"
                aria-labelledby="free-heading"
              >
                <div className="section-heading">
                  <div>
                    <h2 id="free-heading">Free-Time Analysis</h2>
                    <p>Internal gaps between consecutive classes.</p>
                  </div>
                </div>
                <div className="free-stats">
                  <article>
                    <small>Total gaps</small>
                    <strong>{gaps.length}</strong>
                    <span>{formatDuration(freeTime.totalMinutes)} combined</span>
                  </article>
                  <article>
                    <small>Average gap</small>
                    <strong>{formatDuration(freeTime.averageMinutes)}</strong>
                    <span>Between classes</span>
                  </article>
                  <article>
                    <small>Longest break</small>
                    <strong>
                      {freeTime.longestGap ? formatDuration(freeTime.longestGap.minutes) : "None"}
                    </strong>
                    <span>
                      {freeTime.longestGap
                        ? WEEKDAYS.find((day) => day.id === freeTime.longestGap?.day)?.label
                        : "No internal gaps"}
                    </span>
                  </article>
                </div>

                {gaps.length ? (
                  <div className="timeline-list">
                    {WEEKDAYS.map((day) => {
                      const dayClasses = uniqueRecords
                        .filter((item) => item.day === day.id)
                        .sort(
                          (first, second) =>
                            timeToMinutes(first.startTime) - timeToMinutes(second.startTime),
                        );
                      if (dayClasses.length < 2) return null;
                      return (
                        <div className="day-timeline" key={day.id}>
                          <strong>{day.label}</strong>
                          <div>
                            {dayClasses.map((item, index) => {
                              const next = dayClasses[index + 1];
                              const gapMinutes = next
                                ? timeToMinutes(next.startTime) - timeToMinutes(item.endTime)
                                : 0;
                              return (
                                <span className="timeline-pair" key={item.id}>
                                  <span className="timeline-class" title={item.courseName}>
                                    {item.courseCode}
                                    <small>{formatTime(item.startTime)}</small>
                                  </span>
                                  {gapMinutes > 0 && (
                                    <span className="timeline-gap">
                                      Free
                                      <small>{formatDuration(gapMinutes)}</small>
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="analytics-inline-empty">
                    {uniqueRecords.length ? "No gaps between classes for this selection." : "No gaps to analyse."}
                  </div>
                )}
                {gaps.length > 0 && skippedDays.length > 0 && (
                  <p className="timeline-note">
                    {skippedDays.join(", ")} {skippedDays.length === 1 ? "has" : "have"} fewer than two
                    classes, so there is no gap between classes to show.
                  </p>
                )}
              </section>
            )}

            <section className="analytics-section chart-card" aria-labelledby="column-heading">
              <div className="section-heading">
                <div>
                  <h2 id="column-heading">Classes by Weekday</h2>
                  <p>Number of scheduled sessions each day.</p>
                </div>
              </div>
              <GoogleChart
                type="ColumnChart"
                data={columnData}
                options={columnOptions}
                empty={!uniqueRecords.length}
                label="Classes by weekday"
              />
              <div className="chart-key">
                <span>
                  <i className="navy" /> Busiest
                </span>
                <span>
                  <i /> Other days
                </span>
              </div>
            </section>

            <section className="analytics-section chart-card" aria-labelledby="pie-heading">
              <div className="section-heading">
                <div>
                  <h2 id="pie-heading">Course Distribution</h2>
                  <p>Share of scheduled sessions by course.</p>
                </div>
              </div>
              <GoogleChart
                type="PieChart"
                data={pieData}
                options={pieOptions}
                empty={!courses.length}
                label="Course distribution"
              />
            </section>

            <section
              className="analytics-section insights-section"
              aria-labelledby="insights-heading"
            >
              <div className="section-heading">
                <div>
                  <h2 id="insights-heading">Academic Insights</h2>
                  <p>
                    {isFaculty
                      ? "Generated from the selected faculty timetable."
                      : "Generated from your selected timetable."}
                  </p>
                </div>
              </div>
              <div className="insights-list">
                <article>
                  <span>
                    <Icon name="spark" />
                  </span>
                  <p>{busiestDescription}</p>
                </article>
                {lightestDays.length > 0 && (
                  <article>
                    <span>
                      <Icon name="calendar" />
                    </span>
                    <p>
                      {lightestDays.map((day) => day.label).join(" and ")}{" "}
                      {lightestDays.length > 1 ? "are" : "is"} {isFaculty ? "the" : "your"} lightest
                      active {lightestDays.length > 1 ? "days" : "day"} at{" "}
                      {formatDuration(lightestMinutes)}.
                    </p>
                  </article>
                )}
                <article>
                  <span>
                    <Icon name="clock" />
                  </span>
                  <p>
                    {isFaculty
                      ? `${subject} schedules ${formatDuration(totalMinutes)} of teaching`
                      : role === "lecturer"
                        ? `You teach ${formatDuration(totalMinutes)}`
                        : `You have ${formatDuration(totalMinutes)} of contact time`}
                    {weekday === "all"
                      ? `, averaging ${formatDuration(Math.round(totalMinutes / Math.max(1, activeDayCount)))} per active day (${activeDayCount} of 5 weekdays).`
                      : ` on ${WEEKDAYS.find((day) => day.id === weekday)?.label}.`}
                  </p>
                </article>
                {!isFaculty && freeTime.longestGap && (
                  <article>
                    <span>
                      <Icon name="clock" />
                    </span>
                    <p>
                      Your longest internal break is {formatDuration(freeTime.longestGap.minutes)}{" "}
                      on {WEEKDAYS.find((day) => day.id === freeTime.longestGap?.day)?.label}.
                    </p>
                  </article>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      <BottomNavigation
        activeItem="analytics"
        allowedItems={navigationForRole(role)}
        onNavigate={(item) => {
          if (item !== "analytics") onNavigate(item);
        }}
        onLogout={onLogout}
      />

      {toast && (
        <div className="app-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
