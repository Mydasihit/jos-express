import { describe, it, expect } from "vitest";
import { toIntlPhone, displayPhone, maskPhone } from "../../src/lib/pilot.config";

describe("toIntlPhone", () => {
  it.each([
    ["0803 123 4567", "2348031234567"],
    ["08031234567", "2348031234567"],
    ["+234 803 123 4567", "2348031234567"],
    ["2348031234567", "2348031234567"],
    ["803-123-4567", "2348031234567"],
    ["0703 000 0000", "2347030000000"],
    ["0912 345 6789", "2349123456789"],
  ])("accepts %s", (input, expected) => {
    expect(toIntlPhone(input)).toBe(expected);
  });

  it.each([
    "",
    "12345",
    "0803123456", // too short
    "080312345678", // too long
    "+2348031234567890", // too long
    "05031234567", // not a mobile prefix
    "+44 7700 900123",
  ])("rejects %s", (input) => {
    expect(toIntlPhone(input)).toBeNull();
  });
});

describe("display", () => {
  it("formats as 0803 123 4567", () => {
    expect(displayPhone("2348031234567")).toBe("0803 123 4567");
  });
  it("masks all but the last 4", () => {
    expect(maskPhone("2348031234567")).toBe("0803 ••• 4567");
  });
});
