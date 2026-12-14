import { describe, expect, it } from "vitest";
import { clearSession, loadRememberedId, loadSession, saveRememberedId, saveSession, SESSION_STORAGE_KEY, type AppSession } from "./session";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

const NOW = Date.parse("2026-12-14T04:00:00Z");
const session = (overrides: Partial<AppSession> = {}): AppSession => ({
  id: "2f7a8f1e-0000-4000-8000-000000000001",
  token: "t".repeat(43),
  principal: { id: "STU001", utmId: "A24CS0001", displayName: "Nur Aina Sofea", role: "student" },
  expiresAt: "2026-12-14T06:00:00.000Z",
  remembered: false,
  ...overrides,
});
const stores = () => ({ persistent: new MemoryStorage(), tab: new MemoryStorage() });

describe("session storage", () => {
  it("keeps a normal session in this tab only", () => {
    const s = stores();
    saveSession(session(), s);
    expect(s.tab.getItem(SESSION_STORAGE_KEY)).toContain("A24CS0001");
    expect(s.persistent.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(loadSession(s, NOW)?.principal.utmId).toBe("A24CS0001");
  });

  it("keeps a remembered session across browser restarts", () => {
    const s = stores();
    saveSession(session({ remembered: true }), s);
    expect(s.persistent.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(loadSession({ persistent: s.persistent }, NOW)?.remembered).toBe(true);
  });

  it("discards expired and malformed sessions", () => {
    const s = stores();
    saveSession(session({ expiresAt: "2026-12-14T03:59:00.000Z" }), s);
    expect(loadSession(s, NOW)).toBeNull();
    expect(s.tab.getItem(SESSION_STORAGE_KEY)).toBeNull();
    s.tab.setItem(SESSION_STORAGE_KEY, "{not json");
    expect(loadSession(s, NOW)).toBeNull();
    s.tab.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...session(), principal: { role: "superuser" } }));
    expect(loadSession(s, NOW)).toBeNull();
  });

  it("clears every copy on logout", () => {
    const s = stores();
    saveSession(session({ remembered: true }), s);
    clearSession(s);
    expect(loadSession(s, NOW)).toBeNull();
  });

  it("remembers only the UTM ID, never the password", () => {
    const s = stores();
    saveRememberedId("A24CS0001", s);
    expect(loadRememberedId(s)).toBe("A24CS0001");
    saveRememberedId(null, s);
    expect(loadRememberedId(s)).toBe("");
  });
});
