import { describe, it, expect } from "vitest";
import {
  DEFAULT_RULES,
  RULES,
  applyRules,
  clockLabel,
  cutoffLabel,
  publicRules,
} from "@/lib/pilot.config";

describe("business rules", () => {
  it("labels times the way customers read them", () => {
    expect(clockLabel("20:00")).toBe("8pm");
    expect(clockLabel("07:30")).toBe("7:30am");
    expect(clockLabel("00:00")).toBe("12am");
    expect(clockLabel("12:15")).toBe("12:15pm");
  });

  it("describes the cut-off relative to departure", () => {
    expect(cutoffLabel({ cutoffDaysBefore: 1, cutoffTime: "20:00" })).toBe("8pm the night before");
    expect(cutoffLabel({ cutoffDaysBefore: 0, cutoffTime: "07:00" })).toBe("7am on the day");
    expect(cutoffLabel({ cutoffDaysBefore: 2, cutoffTime: "18:00" })).toBe("6pm two days before");
  });

  it("merges updates without dropping bank fields, and ignores nulls", () => {
    applyRules({ holdMinutes: 45, bank: { bankName: "GTBank" } as never });
    expect(RULES.holdMinutes).toBe(45);
    expect(RULES.bank.bankName).toBe("GTBank");
    expect(RULES.bank.accountNumber).toBe(DEFAULT_RULES.bank.accountNumber);
    applyRules({ holdMinutes: null as never });
    expect(RULES.holdMinutes).toBe(45);
    applyRules(DEFAULT_RULES);
    expect(RULES).toEqual(DEFAULT_RULES);
  });

  it("never sends internal figures to the browser", () => {
    const p = publicRules() as Record<string, unknown>;
    expect(p.seatCost).toBeUndefined();
    expect(p.guaranteeReserve).toBeUndefined();
    expect(p.holdMinutes).toBe(DEFAULT_RULES.holdMinutes);
  });
});
