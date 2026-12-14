import type { UserRole } from "../types/timetable";
import type { NavigationItem } from "../components/ui";

export type Permission =
  | "personal:timetable"
  | "personal:analytics"
  | "teaching:timetable"
  | "teaching:analytics"
  | "rooms:availability"
  | "faculty:timetable"
  | "faculty:analytics"
  | "rooms:utilisation";

// "rooms:manage" and "room-change:request" were removed: nothing used them, and
// TTMS exposes no write operations, so neither can be granted honestly yet.
const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  // UC07 (View Room Availability) is open to all three roles (SRS Table 3.1).
  student: new Set(["personal:timetable", "personal:analytics", "rooms:availability"]),
  lecturer: new Set(["teaching:timetable", "teaching:analytics", "rooms:availability"]),
  admin: new Set([
    "faculty:timetable",
    "faculty:analytics",
    "rooms:availability",
    "rooms:utilisation",
  ]),
};

export type Screen = NavigationItem;
export type DataScope = "personal" | "teaching" | "faculty";

const SCREEN_ORDER: Screen[] = ["timetable", "analytics", "rooms"];

export function can(role: UserRole, permission: Permission) {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Which slice of the timetable a role may see. */
export function dataScopeForRole(role: UserRole): DataScope {
  if (can(role, "faculty:timetable")) return "faculty";
  if (can(role, "teaching:timetable")) return "teaching";
  return "personal";
}

export function canAccessScreen(role: UserRole, screen: Screen) {
  if (screen === "timetable") {
    return (
      can(role, "personal:timetable") ||
      can(role, "teaching:timetable") ||
      can(role, "faculty:timetable")
    );
  }
  if (screen === "analytics") {
    return (
      can(role, "personal:analytics") ||
      can(role, "teaching:analytics") ||
      can(role, "faculty:analytics")
    );
  }
  return can(role, "rooms:availability");
}

export function navigationForRole(role: UserRole): NavigationItem[] {
  return SCREEN_ORDER.filter((screen) => canAccessScreen(role, screen));
}
