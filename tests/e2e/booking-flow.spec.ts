import { test, expect } from "@playwright/test";
import { createTrip, deleteTrip, bookViaRpc, getBooking, db } from "./db";

const created: string[] = [];
test.afterAll(async () => {
  for (const id of created) await deleteTrip(id);
});

async function trip(opts: Parameters<typeof createTrip>[0] = {}) {
  const t = await createTrip(opts);
  created.push(t.id);
  return t;
}

test("1. search shows price, seats left, drop-off and guarantee badge", async ({ page }) => {
  const t = await trip();
  await bookViaRpc(t.id, [3]);
  await page.goto(`/search?from=Jos&to=Abuja&date=${t.date}`);
  const card = page.getByRole("button", { name: /9:00/ });
  await expect(card).toContainText("₦21,500");
  await expect(card).toContainText("3 seats left");
  await expect(card).toContainText("Drops at Jabi");
  await expect(card).toContainText("Guaranteed departure");
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/trip/${t.id}/seats`));
});

test("1b. a departure past its cut-off shows Booking closed and cannot be opened", async ({
  page,
}) => {
  const t = await trip({ cutoffAt: new Date(Date.now() - 60_000).toISOString() });
  await page.goto(`/search?from=Jos&to=Abuja&date=${t.date}`);
  const card = page.getByRole("button", { name: /9:00/ });
  await expect(card).toContainText("Booking closed");
  await expect(card).toBeDisabled();
  // Opening the seat page directly is refused too.
  await page.goto(`/trip/${t.id}/seats`);
  await expect(page.getByRole("heading", { name: "Booking closed" })).toBeVisible();
});

test("2. seat map: driver left, seat 1 front-right, seats 2-4 back, taken disabled", async ({
  page,
}) => {
  const t = await trip();
  await bookViaRpc(t.id, [2]);
  await page.goto(`/trip/${t.id}/seats`);
  const driver = page.getByText("Driver", { exact: true });
  const seat1 = page.getByRole("button", { name: /^Seat 1 \(front\)/ });
  await expect(seat1).toBeVisible();
  const d = (await driver.boundingBox())!;
  const s1 = (await seat1.boundingBox())!;
  expect(d.x).toBeLessThan(s1.x); // driver on the left, seat 1 on the right
  expect(Math.abs(d.y - s1.y)).toBeLessThan(5); // same (front) row
  for (const n of [2, 3, 4]) {
    const b = (await page
      .getByRole("button", { name: new RegExp(`^Seat ${n}\\b`) })
      .boundingBox())!;
    expect(b.y).toBeGreaterThan(s1.y + 20); // back row
  }
  await expect(page.getByRole("button", { name: "Seat 2, taken" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Seat 3$/ })).toBeEnabled();
});

test("3. checkout validates name, phone and terms, then holds the seat", async ({ page }) => {
  const t = await trip();
  await page.goto(`/trip/${t.id}/pay?seats=1`);
  const submit = page.getByRole("button", { name: /Hold my seat/ });
  const alert = page.getByRole("alert");

  await submit.click();
  await expect(alert).toHaveText("Enter your full name.");

  await page.getByLabel("Full name").fill("Aisha Bello");
  for (const bad of ["12345", "0803123456", "080312345678", "+2348031234567890", "05031234567"]) {
    await page.getByLabel(/Phone number/).fill(bad);
    await submit.click();
    await expect(alert, `should reject ${bad}`).toContainText("valid Nigerian phone");
  }
  await page.getByLabel(/Phone number/).fill("0803 123 4567");
  await submit.click();
  await expect(alert).toHaveText("Please accept the booking terms.");

  await page.getByRole("checkbox").check();
  await submit.click();
  await expect(page).toHaveURL(/\/booking\/JX-[A-Z0-9]{6}$/);
  const ref = page.url().split("/").pop()!;
  const b = await getBooking(ref);
  expect(b.status).toBe("reserved");
  expect(b.contact_phone).toBe("2348031234567");
  expect(b.seats).toEqual([1]);
});

test("3b. accepts +234 and 234 phone formats, normalised to 234…", async ({ page }) => {
  for (const [input, seat] of [
    ["+234 803 123 4567", 2],
    ["2348031234567", 3],
  ] as const) {
    const t = await trip();
    await page.goto(`/trip/${t.id}/pay?seats=${seat}`);
    await page.getByLabel("Full name").fill("Musa Danjuma");
    await page.getByLabel(/Phone number/).fill(input);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /Hold my seat/ }).click();
    await expect(page).toHaveURL(/\/booking\/JX-/);
    const b = await getBooking(page.url().split("/").pop()!);
    expect(b.contact_phone).toBe("2348031234567");
  }
});

test("4. ticket page: bank details, copy buttons, WhatsApp link, countdown, policy", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const t = await trip();
  const { o_reference: ref } = await bookViaRpc(t.id, [4]);
  await page.goto(`/booking/${ref}`);
  await expect(page.getByText("Awaiting payment")).toBeVisible();
  for (const v of ["UBA", "YARIES DIGITAL LABS", "1031839199", "₦21,500"]) {
    await expect(page.getByText(v, { exact: true }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Copy Account no." }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("1031839199");
  const wa = page.getByRole("link", { name: /send receipt on WhatsApp/ });
  await expect(wa).toHaveAttribute("href", new RegExp(`wa\\.me/2348064103799\\?text=.*${ref}`));
  await expect(page.getByText(/Seat held for \d+ more minutes/)).toBeVisible();
  await expect(page.getByText(/Free cancellation until 8pm the night before/)).toBeVisible();
});

test("5. two parallel bookings for the same seat: exactly one succeeds", async () => {
  const t = await trip();
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, (_, i) => bookViaRpc(t.id, [1], `234803123456${i}`)),
  );
  const ok = results.filter((r) => r.status === "fulfilled");
  expect(ok).toHaveLength(1);
  const { data } = await db()
    .from("bookings")
    .select("id")
    .eq("trip_id", t.id)
    .neq("status", "cancelled");
  expect(data).toHaveLength(1);
});

test("6. a hold older than 60 minutes is released and the seat frees up", async ({ page }) => {
  const t = await trip();
  const { o_reference: ref, o_booking_id: id } = await bookViaRpc(t.id, [2]);
  await db()
    .from("bookings")
    .update({ created_at: new Date(Date.now() - 61 * 60_000).toISOString() })
    .eq("id", id);
  await page.goto(`/trip/${t.id}/seats`); // any read releases expired holds
  await expect(page.getByRole("button", { name: /^Seat 2$/ })).toBeEnabled();
  const b = await getBooking(ref);
  expect(b.status).toBe("cancelled");
  expect(b.cancel_reason).toBe("payment_timeout");
  // And it can be booked again.
  await bookViaRpc(t.id, [2], "2348099999999");
});

test("7. customer cancel: wrong last-4 rejected, right digits cancel; paid → refund due", async ({
  page,
}) => {
  const t = await trip();
  const { o_reference: held } = await bookViaRpc(t.id, [1], "2348031234567");
  await page.goto(`/booking/${held}`);
  await page.getByRole("button", { name: "Cancel booking" }).click();
  const input = page.getByLabel(/Last 4 digits/);
  await input.fill("0000");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("alert")).toContainText("does not match");
  await input.fill("4567");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  expect((await getBooking(held)).refund_due).toBe(false);

  const { o_reference: paid, o_booking_id } = await bookViaRpc(t.id, [2], "2348031234567");
  await db()
    .from("bookings")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", o_booking_id);
  await page.goto(`/booking/${paid}`);
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByLabel(/Last 4 digits/).fill("4567");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  const b = await getBooking(paid);
  expect(b.status).toBe("cancelled");
  expect(b.refund_due).toBe(true);
});

test("7b. cancelling after the cut-off is refused", async ({ page }) => {
  const t = await trip();
  const { o_reference: ref } = await bookViaRpc(t.id, [3]);
  await db()
    .from("trips")
    .update({ booking_cutoff_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("id", t.id);
  await page.goto(`/booking/${ref}`);
  await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
});

test("9. tickets tab lists bookings from this device and finds any by reference", async ({
  page,
}) => {
  const t = await trip();
  const { o_reference: mine } = await bookViaRpc(t.id, [1]);
  const { o_reference: other } = await bookViaRpc(t.id, [2], "2348011112222");
  await page.goto(`/booking/${mine}`); // viewing a ticket remembers it on this device
  await expect(page.getByText(mine).first()).toBeVisible();
  await page.goto("/tickets");
  await expect(page.getByRole("link", { name: new RegExp(mine) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(other) })).toHaveCount(0);
  await page.getByLabel("Booking reference").fill(other.toLowerCase());
  await page.getByRole("button", { name: "Find ticket" }).click();
  await expect(page).toHaveURL(new RegExp(`/booking/${other}`, "i"));
  await expect(page.getByText(other).first()).toBeVisible();
});
