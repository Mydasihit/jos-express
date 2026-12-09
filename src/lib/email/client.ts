// Resend send wrapper. Routes through the Lovable connector gateway so we
// share billing and don't need a raw provider SDK. Best-effort — never
// throws to the caller, so a mail failure can't roll back a booking.

const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend/emails";

export const FROM = "Jos Express <noreply@josexpress.online>";
// josexpress.online has no mailbox, so replies go to an inbox set in env.
export const REPLY_TO = process.env.EMAIL_REPLY_TO?.trim() || "support@josexpress.online";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  tags?: Array<{ name: string; value: string }>;
  /** Header the mail client uses to collapse duplicates. */
  idempotencyKey?: string;
  /** Extra MIME headers, e.g. List-Unsubscribe on marketing emails. */
  headers?: Record<string, string>;
};

export async function sendEmail(input: SendEmailInput): Promise<{ ok: boolean; error?: string }> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) {
    console.error("[email] missing RESEND_API_KEY; skipping send");
    return { ok: false, error: "email_not_configured" };
  }

  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  const clean = recipients.map((r) => r?.trim()).filter((r): r is string => !!r);
  if (clean.length === 0) return { ok: false, error: "no_recipients" };

  // On Lovable hosting, go through Lovable's gateway; elsewhere (Vercel) call Resend directly.
  const viaGateway = !!LOVABLE_API_KEY;
  const headers: Record<string, string> = viaGateway
    ? {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      }
    : { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` };
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey.slice(0, 256);

  try {
    const res = await fetch(viaGateway ? GATEWAY_URL : "https://api.resend.com/emails", {
      method: "POST",
      headers,
      body: JSON.stringify({
        from: FROM,
        to: clean,
        reply_to: REPLY_TO,
        subject: input.subject,
        html: input.html,
        text: input.text,
        tags: input.tags,
        headers: input.headers,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(
        `[email] Resend send failed [${res.status}] to=${clean.join(",")} subject="${input.subject}": ${body}`,
      );
      return { ok: false, error: `resend_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[email] network error sending email", err);
    return { ok: false, error: "network_error" };
  }
}
