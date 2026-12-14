import { describe, it, expect } from "vitest";
import { defaultLayout, seatLabel, seatRows } from "@/lib/pilot.config";

describe("seat layouts", () => {
  it("keeps today's 5-seater car: seat 1 in front, 3 at the back", () => {
    expect(seatRows(4)).toEqual({ front: [1], rows: [[2, 3, 4]] });
    expect(seatLabel(1)).toBe("Seat 1 (front)");
    expect(seatLabel(3)).toBe("Seat 3 (back)");
    expect(seatLabel(3, null, 4)).toBe("Seat 3 (back)");
  });

  it("lays out a Sienna as 1 front and two rows of 3", () => {
    const l = { front: 1, perRow: 3 };
    expect(seatRows(7, l)).toEqual({
      front: [1],
      rows: [
        [2, 3, 4],
        [5, 6, 7],
      ],
    });
    expect(seatLabel(5, l, 7)).toBe("Seat 5 (row 2)");
  });

  it("handles a bus with two front seats and a short last row", () => {
    const l = { front: 2, perRow: 4 };
    const { front, rows } = seatRows(13, l);
    expect(front).toEqual([1, 2]);
    expect(rows).toEqual([
      [3, 4, 5, 6],
      [7, 8, 9, 10],
      [11, 12, 13],
    ]);
    expect(seatLabel(2, l, 13)).toBe("Seat 2 (front)");
    expect(seatLabel(12, l, 13)).toBe("Seat 12 (row 3)");
  });

  it("allows no seat beside the driver", () => {
    expect(seatRows(6, { front: 0, perRow: 3 })).toEqual({
      front: [],
      rows: [
        [1, 2, 3],
        [4, 5, 6],
      ],
    });
  });

  it("defaults bigger departures without a vehicle to rows of 4", () => {
    expect(defaultLayout(4)).toEqual({ front: 1, perRow: 3 });
    expect(defaultLayout(9)).toEqual({ front: 1, perRow: 4 });
  });
});
