import { useMemo } from "react";
import { dataScopeForRole } from "../auth/rbac";
import { useActiveSession } from "../auth/SessionContext";
import { defaultSemesterId, useSemesters, useTimetable } from "../controllers/dataController";
import { detectClashes } from "../utils/timetable";

/**
 * Header bell for timetable clashes (UC06) in the signed-in user's current
 * semester. The dot appears only when at least one clash exists. Data comes from
 * the same cache as the Timetable page, so this costs no extra request.
 */
export default function AlertBell({
  onActivate,
}: {
  onActivate: (message: string, clashCount: number) => void;
}) {
  const { session } = useActiveSession();
  const semesters = useSemesters(session);
  const semesterId = semesters.data?.length ? defaultSemesterId(semesters.data) : null;
  const timetable = useTimetable(session, semesterId);
  const clashCount = useMemo(
    () =>
      timetable.data ? detectClashes(timetable.data.classes, dataScopeForRole(session.principal.role)).length : 0,
    [session.principal.role, timetable.data],
  );

  const label =
    clashCount === 0
      ? "Timetable alerts: none"
      : `Timetable alerts: ${clashCount} ${clashCount === 1 ? "clash" : "clashes"}`;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() =>
        onActivate(
          clashCount === 0
            ? "No timetable clashes detected this semester."
            : `${clashCount} timetable ${clashCount === 1 ? "clash" : "clashes"} detected. See Timetable Alerts.`,
          clashCount,
        )
      }
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
      {clashCount > 0 && <i />}
    </button>
  );
}
