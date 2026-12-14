import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { useTheme } from "../../theme";

function cx(...classes: unknown[]) {
  return classes
    .filter((value): value is string => typeof value === "string" && value !== "")
    .join(" ");
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  fullWidth?: boolean;
  loading?: boolean;
};

export function PrimaryButton({
  children,
  className,
  disabled,
  fullWidth = false,
  loading = false,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cx("ui-button ui-button--primary", fullWidth && "ui-button--full", className)}
      disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading && <span className="ui-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function SecondaryButton({ children, className, fullWidth = false, ...props }: ButtonProps) {
  return (
    <button
      className={cx("ui-button ui-button--secondary", fullWidth && "ui-button--full", className)}
      {...props}
    >
      {children}
    </button>
  );
}

export type InputFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  error?: string;
  hint?: string;
  leadingIcon?: ReactNode;
  trailingAction?: ReactNode;
};

export function InputField({
  className,
  error,
  hint,
  id: providedId,
  label,
  leadingIcon,
  trailingAction,
  ...props
}: InputFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const descriptionId = error || hint ? `${id}-description` : undefined;

  return (
    <div className={cx("ui-field", className)}>
      <label htmlFor={id}>{label}</label>
      <div
        className={cx(
          "ui-input-wrap",
          leadingIcon && "ui-input-wrap--leading",
          trailingAction && "ui-input-wrap--trailing",
          error && "ui-input-wrap--error",
        )}
      >
        {leadingIcon && <span className="ui-input-icon">{leadingIcon}</span>}
        <input id={id} aria-invalid={Boolean(error)} aria-describedby={descriptionId} {...props} />
        {trailingAction && <span className="ui-input-action">{trailingAction}</span>}
      </div>
      {(error || hint) && (
        <small
          id={descriptionId}
          className={cx("ui-field-message", error && "ui-field-message--error")}
        >
          {error || hint}
        </small>
      )}
    </div>
  );
}

export function StatisticCard({
  label,
  value,
  icon,
  detail,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <article className={cx("ui-card ui-statistic-card", className)}>
      {icon && <span className="ui-statistic-card__icon">{icon}</span>}
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </article>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("ui-page-header", className)}>
      <div>
        {eyebrow && <p>{eyebrow}</p>}
        <h1>{title}</h1>
        {subtitle && <span>{subtitle}</span>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}

export type NavigationItem = "timetable" | "analytics" | "rooms";

const navigationIcons: Record<NavigationItem | "logout", ReactNode> = {
  timetable: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </>
  ),
  analytics: <path d="M4 20V10m6 10V4m6 16v-7m4 7H2" />,
  rooms: (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h9v18M15 8h5v13M2 21h20" />
      <path d="M8 7h3M8 11h3M8 15h3" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17l5-5-5-5M15 12H3" />
      <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
    </>
  ),
};

function NavigationIcon({ name }: { name: NavigationItem | "logout" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {navigationIcons[name]}
    </svg>
  );
}

export function BottomNavigation({
  activeItem,
  allowedItems = ["timetable", "analytics", "rooms"],
  onNavigate,
  onLogout,
}: {
  activeItem: NavigationItem;
  allowedItems?: NavigationItem[];
  onNavigate: (item: NavigationItem) => void;
  onLogout: () => void;
}) {
  const items: Array<{ id: NavigationItem; label: string }> = [
    { id: "timetable", label: "Timetable" },
    { id: "analytics", label: "Analytics" },
    { id: "rooms", label: "Rooms" },
  ];

  return (
    <nav
      className="bottom-nav"
      aria-label="Main navigation"
      style={{ gridTemplateColumns: `repeat(${allowedItems.length + 1}, minmax(0, 1fr))` }}
    >
      {items
        .filter((item) => allowedItems.includes(item.id))
        .map((item) => {
          const active = activeItem === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={active ? "active" : undefined}
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <NavigationIcon name={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}
      <button type="button" onClick={onLogout}>
        <NavigationIcon name="logout" />
        <span>Logout</span>
      </button>
    </nav>
  );
}

export function LoadingState({
  label = "Loading…",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cx("ui-state", compact && "ui-state--compact")}
      role="status"
      aria-live="polite"
    >
      <span className="ui-spinner ui-spinner--navy" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="ui-card ui-state ui-empty-state" role="status" aria-live="polite">
      {icon && <span className="ui-state__icon">{icon}</span>}
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </section>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      className={cx("theme-toggle", className)}
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      aria-pressed={isDark}
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
    >
      <svg className="theme-toggle__sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="3.5" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg className="theme-toggle__moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.2 15.5A8.5 8.5 0 0 1 8.5 3.8 8.5 8.5 0 1 0 20.2 15.5Z" />
      </svg>
      <span className="sr-only">{isDark ? "Dark mode active" : "Light mode active"}</span>
    </button>
  );
}

export function ErrorMessage({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div className="ui-error-message" role="alert">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 17h.01" />
      </svg>
      <div>
        {title && <strong>{title}</strong>}
        <span>{children}</span>
      </div>
    </div>
  );
}
