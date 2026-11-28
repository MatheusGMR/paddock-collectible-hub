import { describe, expect, it } from "vitest";
import { sennPageRange, sennReportSources } from "../../supabase/functions/_shared/sennAdminQuery";
import { canManageSenn } from "../../supabase/functions/_shared/sennRules";

describe("Senn admin reports", () => {
  it("keeps all requested records in this project's Senn data", () => {
    expect(sennReportSources.readings.table).toBe("senn_readings");
    expect(sennReportSources.alerts.table).toBe("senn_alerts");
    expect(sennReportSources.preferences.table).toBe("senn_preferences");
    expect(sennReportSources.wishes.table).toBe("senn_wishes");
    expect(sennReportSources.events.table).toBe("senn_events");
  });
  it("restricts history and preference access to the designated owner", () => {
    expect(canManageSenn("owner", ["owner"])).toBe(true);
    expect(canManageSenn("other-admin", ["owner"])).toBe(false);
    expect(canManageSenn("collector", ["owner"])).toBe(false);
  });
  it("paginates without overlapping records", () => {
    expect(sennPageRange(0, 25)).toEqual([0, 24]);
    expect(sennPageRange(1, 25)).toEqual([25, 49]);
    expect(() => sennPageRange(-1, 25)).toThrow();
    expect(() => sennPageRange(0, 101)).toThrow();
  });
  it("excludes original messages and pairing credentials from reports", () => {
    expect(sennReportSources.readings.columns.split(",")).not.toContain("message_key");
    expect(sennReportSources.readings.columns.split(",")).toContain("summary");
    expect(sennReportSources.preferences.columns.split(",")).toContain("consent_at");
  });
});