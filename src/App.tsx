import { Component, type ErrorInfo, type ReactNode, useState } from "react";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import LoginPage, { type LoginSubmission } from "./pages/LoginPage";
import RoomDashboard from "./pages/RoomDashboard";
import TimetableDashboard from "./pages/TimetableDashboard";
import TimetableLookup, { type LookupTarget } from "./pages/TimetableLookup";
import { ThemeToggle } from "./components/ui";
import { canAccessScreen, type Screen } from "./auth/rbac";
import { useSessionContext } from "./auth/SessionContext";
import { saveRememberedId } from "./auth/session";
import { signIn } from "./controllers/authController";

class AnalyticsBoundary extends Component<
  { children: ReactNode; onBack: () => void; onLogout: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Analytics Dashboard could not render.", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="app-shell dashboard-shell analytics-shell">
        <header className="dashboard-header analytics-header">
          <div className="boundary-theme-toggle">
            <ThemeToggle />
          </div>
          <div className="app-brand">
            <img src="/utm-logo.png" onError={(event) => { event.currentTarget.style.display = "none"; }} alt="UTM" />
            <span>
              <small>FACULTY OF COMPUTING</small>
              <strong>Timetable Analytics</strong>
            </span>
          </div>
          <div className="page-intro analytics-intro">
            <div>
              <p>ACADEMIC WORKLOAD OVERVIEW</p>
              <h1>Timetable Analytics</h1>
              <span>Understand your workload and make better use of your time.</span>
            </div>
          </div>
        </header>
        <div className="dashboard-content analytics-content">
          <section className="analytics-empty analytics-recovery" role="alert">
            <strong>Analytics data is not available yet.</strong>
            <p>
              An unexpected analytics error occurred. Your timetable and login session are still
              safe.
            </p>
            <button type="button" onClick={this.props.onBack}>
              Return to Timetable
            </button>
            <button type="button" className="secondary-action" onClick={this.props.onLogout}>
              Logout
            </button>
          </section>
        </div>
      </main>
    );
  }
}

export default function App() {
  const { status, session, notice, startSession, endSession } = useSessionContext();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [screen, setScreen] = useState<Screen>("timetable");
  // UC10/UC11: the lookup page opens on top of a tab and "Back" returns to it.
  const [lookup, setLookup] = useState<{ target: LookupTarget; from: Screen } | null>(null);

  async function handleLogin(submission: LoginSubmission) {
    setError("");
    setCanRetry(false);
    setLoading(true);
    try {
      const result = await signIn({
        utmId: submission.identifier,
        password: submission.password,
        rememberMe: submission.rememberMe,
      });
      if (!result.ok) {
        setError(result.message);
        setCanRetry(result.kind === "network" || result.kind === "server");
        return;
      }
      saveRememberedId(submission.rememberMe ? submission.identifier : null);
      setScreen("timetable");
      startSession(result.session);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    setScreen("timetable");
    setLookup(null);
    setError("");
    void endSession();
  }

  if (status === "checking") {
    return (
      <main className="boot-screen" aria-busy="true">
        <img src="/utm-logo.png" onError={(event) => { event.currentTarget.style.display = "none"; }} alt="UTM" />
        <p>Checking your session…</p>
      </main>
    );
  }

  if (!session) {
    return (
      <LoginPage
        loading={loading}
        authenticationError={error}
        canRetry={canRetry}
        notice={notice}
        onLogin={handleLogin}
      />
    );
  }

  const safeScreen = canAccessScreen(session.principal.role, screen) ? screen : "timetable";
  const navigate = (next: Screen) => {
    setLookup(null);
    setScreen(next);
  };
  const navigation = { onNavigate: navigate, onLogout: handleLogout };

  if (lookup) {
    return (
      <TimetableLookup
        key={`${session.id}:${lookup.target.mode}:${lookup.target.id ?? ""}`}
        initial={lookup.target}
        onBack={() => navigate(lookup.from)}
        {...navigation}
      />
    );
  }

  // Pages are keyed by session id so a new sign-in never inherits the previous
  // user's filters, search text or open dialogs.
  if (safeScreen === "analytics") {
    return (
      <AnalyticsBoundary
        key={session.id}
        onBack={() => setScreen("timetable")}
        onLogout={handleLogout}
      >
        <AnalyticsDashboard {...navigation} />
      </AnalyticsBoundary>
    );
  }

  if (safeScreen === "rooms") {
    return (
      <RoomDashboard
        key={session.id}
        {...navigation}
        onOpenVenue={(roomCode, semesterId) =>
          setLookup({ target: { mode: "venue", id: roomCode, ...(semesterId ? { semesterId } : {}) }, from: "rooms" })
        }
      />
    );
  }

  return (
    <TimetableDashboard
      key={session.id}
      {...navigation}
      onOpenLookup={() => setLookup({ target: { mode: "lecturer" }, from: "timetable" })}
    />
  );
}
