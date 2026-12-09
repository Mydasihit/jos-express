import { test, expect, type Page } from "@playwright/test";
import { createTrip, deleteTrip, bookViaRpc, getBooking, getTrip, db } from "./db";

const created: string[] = [];
test.afterAll(async () => {
  for (const id of created) await deleteTrip(id);
});

export async function signInAsAdmin(page: Page) {
  // Wait for the page to finish loading so the click runs the app's sign-in.
  await page.goto("/auth", { waitUntil: "networkidle" });
  await page.getByPlaceholder("you@example.com").fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByPlaceholder("At least 8 characters").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/auth"));
}

async function openDeskOn(page: Page, date: string) {
  await page.goto(`/admin/pilot?date=${date}`);
}

function rowFor(page: Page, ref: string) {
  return page.locator("li", { hasText: ref });
}

test.describe("8. admin pilot desk", () => {
  test.beforeEach(async ({ page }) => {
    page.on("dialog", (d) => d.accept()); // the desk confirms risky actions
    await signInAsAdmin(page);
  });

  test("confirm, board, no-show, cancel, refund and the seat counts follow", async ({ page }) => {
    const t = await createTrip();
    created.push(t.id);
    const a = await bookViaRpc(t.id, [1], "2348030000001", "Ada Paid");
    const b = await bookViaRpc(t.id, [2], "2348030000002", "Bayo NoShow");
    const c = await bookViaRpc(t.id, [3], "2348030000003", "Chi Cancel");
    await openDeskOn(page, t.date);
    const card = page.locator("section", { hasText: a.o_reference });
    await expect(card).toContainText("0 paid · 3 held · 1 free of 4");

    for (const r of [a, b, c]) {
      await rowFor(page, r.o_reference).getByRole("button", { name: "Confirm payment" }).click();
      await expect(rowFor(page, r.o_reference)).toContainText("Paid");
    }
    await expect(card).toContainText("3 paid · 0 held · 1 free of 4");
    expect((await getBooking(a.o_reference)).paid_at).toBeTruthy();

    await rowFor(page, a.o_reference).getByRole("button", { name: "Boarded" }).click();
    await expect(rowFor(page, a.o_reference)).toContainText("Boarded");

    await rowFor(page, b.o_reference).getByRole("button", { name: "No-show" }).click();
    await expect(rowFor(page, b.o_reference)).toContainText("No-show");
    expect((await getBooking(b.o_reference)).refund_due).toBe(false);

    await rowFor(page, c.o_reference).getByRole("button", { name: "Cancel" }).click();
    await expect(rowFor(page, c.o_reference)).toContainText("Refund due");
    await expect(card).toContainText("1 paid · 0 held · 2 free of 4"); // boarded counts as paid
    expect((await getTrip(t.id)).seats_taken).toBe(2);

    await rowFor(page, c.o_reference).getByRole("button", { name: "Mark refunded" }).click();
    await expect.poll(async () => (await getBooking(c.o_reference)).status).toBe("refunded");
    expect((await getBooking(c.o_reference)).refund_due).toBe(false);
  });

  test("boarding is refused on a cancelled booking", async () => {
    const t = await createTrip();
    created.push(t.id);
    const x = await bookViaRpc(t.id, [4]);
    await db().from("bookings").update({ status: "cancelled" }).eq("id", x.o_booking_id);
    // Server-side guard, exercised through the SQL function the desk uses.
    const { error } = await db().rpc("pilot_admin_booking_action", {
      _booking_id: x.o_booking_id,
      _action: "mark_boarded",
    });
    expect(error?.message).toMatch(/cannot/i);
    expect((await getTrip(t.id)).seats_taken).toBe(0);
  });

  test("walk-in: allowed after the online cut-off, refuses a sold seat, offer price capped", async () => {
    const t = await createTrip({ cutoffAt: new Date(Date.now() - 60_000).toISOString() });
    created.push(t.id);
    const walkin = (seats: number[], fare?: number) =>
      db().rpc("pilot_walkin_booking", {
        _trip_id: t.id,
        _seats: seats,
        _passengers: seats.map(() => ({ name: "Walk In", phone: "2348031112222" })),
        _fare_per_seat: fare,
      });
    const first = await walkin([3], 17000);
    expect(first.error).toBeNull();
    const ref = first.data![0].o_reference;
    const b = await getBooking(ref);
    expect(b.status).toBe("paid");
    expect(b.total).toBe(17000);
    expect(b.channel).toBe("walk_in");
    const clash = await walkin([3]);
    expect(clash.error?.message).toMatch(/already sold/);
    const tooDear = await walkin([4], 999999);
    expect(tooDear.error?.message).toMatch(/fare/);
    expect((await getTrip(t.id)).seats_taken).toBe(1);
  });

  test("guarantee toggle on one departure and the stop rule for all", async ({ page }) => {
    const t = await createTrip({ time: "07:17" }); // unusual time to pick out this card
    const later = await createTrip();
    created.push(t.id, later.id);
    await openDeskOn(page, t.date);
    const card = page.locator("section", { hasText: "7:17 am" });
    await card.getByRole("button", { name: "Guaranteed" }).click();
    await expect(card.getByRole("button", { name: "Departs when full" })).toBeVisible();
    expect((await getTrip(t.id)).guaranteed).toBe(false);

    await page.getByRole("button", { name: /Pause guarantee/ }).click();
    await expect.poll(async () => (await getTrip(later.id)).guaranteed).toBe(false);
    await page.getByRole("button", { name: /Restore guarantee/ }).click();
    await expect.poll(async () => (await getTrip(later.id)).guaranteed).toBe(true);
  });

  test("metrics count paid seats", async ({ page }) => {
    const t = await createTrip();
    created.push(t.id);
    const p = await bookViaRpc(t.id, [1, 2], "2348030000009", "Metric Pair");
    await db()
      .from("bookings")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", p.o_booking_id);
    await page.goto("/admin/pilot");
    const seatsSold = page.locator("div", { hasText: /^Seats sold/ }).first();
    await expect(seatsSold).toBeVisible();
    const text = await seatsSold.innerText();
    expect(Number(text.match(/Seats sold\s*(\d+)/)?.[1])).toBeGreaterThanOrEqual(2);
  });
});
