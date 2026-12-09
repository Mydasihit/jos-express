// One-click unsubscribe from Jos Express trip-idea emails. Booking emails
// (payment, tickets, reminders) still go out. Links are signed, so nobody
// can unsubscribe someone else.
//   GET  -> link in the email footer; asks to confirm (link scanners only GET)
//   POST -> the confirm button, or RFC 8058 one-click from the mail client

import { createFileRoute } from "@tanstack/react-router";

async function handle(request: Request): Promise<{ ok: boolean }> {
  const url = new URL(request.url);
  const email = (url.searchParams.get("e") ?? "").trim();
  const token = url.searchParams.get("t") ?? "";
  if (!email || !token) return { ok: false };
  const { verifyUnsubscribeToken, optOut } = await import("@/lib/email/journey.server");
  if (!verifyUnsubscribeToken(email, token)) return { ok: false };
  await optOut(email);
  return { ok: true };
}

function page(ok: boolean | "confirm"): Response {
  const msg =
    ok === "confirm"
      ? `<h1>Stop trip ideas?</h1><p>You won't get "need another ride?" emails any more. Emails about seats you book still come through.</p><form method="post"><button type="submit" style="background:#D81F2A;color:#fff;border:0;border-radius:8px;padding:12px 22px;font-weight:700;font-size:15px;cursor:pointer;">Unsubscribe</button></form>`
      : ok
        ? "<h1>You're unsubscribed</h1><p>No more trip ideas from us. You'll still get emails about any seat you book.</p><p>Mark<br/><small>Jos Express</small></p>"
        : "<h1>That link didn't work</h1><p>Reply to any of our emails and I'll take you off the list myself.</p><p>Mark<br/><small>Jos Express</small></p>";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="robots" content="noindex"/><title>Jos Express</title></head>
<body style="margin:0;background:#F4F6FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
<div style="max-width:480px;margin:40px auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,.08);">
<div style="padding:18px;text-align:center;"><img src="/email/logo.jpg" width="150" alt="Jos Express"/></div>
<div style="height:4px;background:#1B2E5F;border-bottom:3px solid #D81F2A;"></div>
<div style="padding:24px 28px;line-height:1.6;">${msg}<p><a href="/" style="color:#D81F2A;font-weight:700;">Back to Jos Express</a></p></div>
</div></body></html>`;
  return new Response(html, {
    status: ok ? 200 : 400,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/public/email/unsubscribe")({
  server: {
    handlers: {
      GET: async () => page("confirm"),
      POST: async ({ request }) => page((await handle(request)).ok),
    },
  },
});
