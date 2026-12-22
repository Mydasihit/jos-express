import { describe, expect, it } from "vitest";
import { analyticsConfig, isPrivatePath, startAnalytics, track } from "@/lib/analytics";

describe("analytics: which pages are measured", () => {
  it("keeps staff, driver, park desk, admin and account pages private", () => {
    for (const p of [
      "/admin",
      "/admin/trips",
      "/driver",
      "/driver/earnings",
      "/park",
      "/park/departures",
      "/staff/checkin",
      "/waybill/new",
      "/auth",
      "/reset-password",
      "/profile",
      "/notifications",
    ]) {
      expect(isPrivatePath(p), p).toBe(true);
    }
  });

  it("measures the public booking pages, including /parks/…", () => {
    for (const p of [
      "/",
      "/search",
      "/trip/abc/seats",
      "/trip/abc/pay",
      "/booking/JX-1234",
      "/tickets",
      "/parks/ngo-talatu-jang",
      "/jos-to-abuja",
      "/privacy",
    ]) {
      expect(isPrivatePath(p), p).toBe(false);
    }
  });
});

describe("analytics: off without IDs", () => {
  it("loads nothing and never throws when no ID is set", () => {
    const c = analyticsConfig();
    expect(c.ga4 ?? c.clarity ?? c.plausible).toBeUndefined();
    expect(startAnalytics("/")).toBe(false);
    expect(() => track("payment_started", { ref: "X" })).not.toThrow();
  });
});
