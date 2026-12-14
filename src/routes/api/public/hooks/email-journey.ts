// pg_cron target (every 10 minutes): sends the time-based booking-journey
// emails: hold expired, night before, morning of, feedback, rebook, win-back.
// Authenticated with EMAIL_HOOK_SECRET as a bearer token.

import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";

function authorized(request: Request): boolean {
  const secret = process.env.EMAIL_HOOK_SECRET;
  const got = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !got || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

export const Route = createFileRoute("/api/public/hooks/email-journey")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        await (await import("@/lib/rules.server")).loadRules();
        if (!process.env.EMAIL_HOOK_SECRET) {
          return new Response("EMAIL_HOOK_SECRET not set", { status: 503 });
        }
        if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
        try {
          const { runJourneyScheduler } = await import("@/lib/email/journey.server");
          const sent = await runJourneyScheduler();
          return Response.json({ ok: true, sent });
        } catch (err) {
          console.error("[email-journey] run failed", err);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
