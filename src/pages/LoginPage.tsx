import { useState, type FormEvent } from "react";
import { ErrorMessage, InputField, PrimaryButton, ThemeToggle } from "../components/ui";
import { validateNonEmptyFields } from "../controllers/authController";
import { loadRememberedId } from "../auth/session";
import type { UserRole } from "../types/timetable";

const roles: Array<{ id: UserRole; label: string; placeholder: string }> = [
  { id: "student", label: "Student", placeholder: "e.g. A24CS0001" },
  { id: "lecturer", label: "Lecturer", placeholder: "e.g. STF1001" },
  { id: "admin", label: "Administrator", placeholder: "e.g. ADM1001" },
];

/** UTMDigital's UTMID self-reset page. Passwords are managed by UTM, not by this app. */
export const UTM_PASSWORD_RESET_URL = "https://utmid.utm.my";

export type LoginSubmission = {
  role: UserRole;
  identifier: string;
  password: string;
  rememberMe: boolean;
};

type LoginPageProps = {
  loading?: boolean;
  authenticationError?: string;
  /** Network problems get a Retry button. */
  canRetry?: boolean;
  notice?: string;
  onLogin: (submission: LoginSubmission) => void | Promise<void>;
};

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20c.5-4 2.6-6 6.5-6s6 2 6.5 6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5.5" y="10" width="13" height="10" rx="2" />
      <path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />
    </svg>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      {hidden && <path d="m4 4 16 16" />}
    </svg>
  );
}

export default function LoginPage({
  loading = false,
  authenticationError = "",
  canRetry = false,
  notice = "",
  onLogin,
}: LoginPageProps) {
  const [rememberedId] = useState(() => loadRememberedId());
  const [role, setRole] = useState<UserRole>("student");
  const [identifier, setIdentifier] = useState(rememberedId);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedId));
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const selectedRole = roles.find((item) => item.id === role)!;

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    setErrors({});
  }

  async function submit() {
    // UC01 step 3: nothing is sent while a field is empty.
    const nextErrors = validateNonEmptyFields(identifier, password);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    await onLogin({ role, identifier: identifier.trim(), password, rememberMe });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit();
  }

  return (
    <main className="login-shell">
      <ThemeToggle className="login-theme-toggle" />
      <section className="brand-panel" aria-label="UTM Timetable Analytics">
        <div className="brand-row">
          <img src="/utm-logo.png" onError={(event) => { event.currentTarget.style.display = "none"; }} alt="Universiti Teknologi Malaysia" />
          <span>Faculty of Computing</span>
        </div>
        <div className="brand-copy">
          <span className="eyebrow">SMART ACADEMIC PLANNING</span>
          <h1>
            Timetable
            <br />
            Analytics
          </h1>
          <p>Your schedule, workload and study time — clearly organised in one place.</p>
        </div>
        <div className="brand-grid" aria-hidden="true" />
      </section>

      <section className="login-panel">
        <div className="login-card">
          <header>
            <div className="mobile-brand">
              <img src="/utm-logo.png" onError={(event) => { event.currentTarget.style.display = "none"; }} alt="Universiti Teknologi Malaysia" />
              <span>Faculty of Computing</span>
            </div>
            <h2>Welcome back</h2>
            <p>Sign in to view your academic timetable.</p>
          </header>

          <form onSubmit={handleSubmit} noValidate>
            <fieldset>
              <legend>Sign in as</legend>
              <div className="role-switcher">
                {roles.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={role === item.id ? "active" : ""}
                    aria-pressed={role === item.id}
                    onClick={() => handleRoleChange(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <InputField
              label="UTM ID or username"
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                if (errors.identifier)
                  setErrors((current) => ({ ...current, identifier: undefined }));
              }}
              autoComplete="username"
              placeholder={selectedRole.placeholder}
              error={errors.identifier}
              leadingIcon={<UserIcon />}
            />

            <InputField
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
              }}
              autoComplete="current-password"
              placeholder="Enter your password"
              error={errors.password}
              leadingIcon={<LockIcon />}
              trailingAction={
                <button
                  className="visibility"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon hidden={showPassword} />
                </button>
              }
            />

            <div className="form-options">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <span title="Keeps you signed in on this device for up to 7 days and remembers your UTM ID. Your password is never stored.">
                  Remember me
                </span>
              </label>
              <a className="text-button" href={UTM_PASSWORD_RESET_URL} target="_blank" rel="noopener noreferrer">
                Forgot password?
              </a>
            </div>

            {notice && !authenticationError && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            {authenticationError && (
              <ErrorMessage>
                {authenticationError}
                {canRetry && (
                  <button type="button" className="retry-inline" onClick={() => void submit()}>
                    Retry
                  </button>
                )}
              </ErrorMessage>
            )}

            <PrimaryButton type="submit" fullWidth loading={loading}>
              {loading ? "Signing in…" : "Sign In"}
              {!loading && <span aria-hidden="true">→</span>}
            </PrimaryButton>
          </form>
        </div>
      </section>
    </main>
  );
}
