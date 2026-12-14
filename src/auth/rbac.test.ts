import { describe, expect, it } from "vitest";
import { can, canAccessScreen, dataScopeForRole, navigationForRole } from "./rbac";

describe("role permissions (SRS Table 3.1)", () => {
  it("gives every role Timetable, Analytics and Rooms", () => {
    expect(navigationForRole("student")).toEqual(["timetable", "analytics", "rooms"]);
    expect(navigationForRole("lecturer")).toEqual(["timetable", "analytics", "rooms"]);
    expect(navigationForRole("admin")).toEqual(["timetable", "analytics", "rooms"]);
  });

  it("lets all three roles check room availability (UC07)", () => {
    expect(canAccessScreen("student", "rooms")).toBe(true);
    expect(can("student", "rooms:availability")).toBe(true);
    expect(can("lecturer", "rooms:availability")).toBe(true);
    expect(can("admin", "rooms:availability")).toBe(true);
  });

  it("limits room utilisation statistics (UC08) to administrators", () => {
    expect(can("admin", "rooms:utilisation")).toBe(true);
    expect(can("lecturer", "rooms:utilisation")).toBe(false);
    expect(can("student", "rooms:utilisation")).toBe(false);
  });

  it("maps roles to data scopes", () => {
    expect(dataScopeForRole("student")).toBe("personal");
    expect(dataScopeForRole("lecturer")).toBe("teaching");
    expect(dataScopeForRole("admin")).toBe("faculty");
  });
});
