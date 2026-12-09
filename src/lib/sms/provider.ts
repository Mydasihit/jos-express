// SMS provider interface and adapters. Termii is the default.
// With no API key set, the "log" provider prints instead of sending.

export type SmsResult = { ok: true; id?: string } | { ok: false; error: string };

export interface SmsProvider {
  readonly name: string;
  /** `to` is 234XXXXXXXXXX. */
  send(to: string, text: string): Promise<SmsResult>;
}

export class LogSmsProvider implements SmsProvider {
  readonly name = "log";
  async send(to: string, text: string): Promise<SmsResult> {
    console.log(`[sms:log] to ${to.slice(0, 6)}••••${to.slice(-3)}: ${text}`);
    return { ok: true, id: "log" };
  }
}

export class TermiiSmsProvider implements SmsProvider {
  readonly name = "termii";
  constructor(
    private apiKey: string,
    private senderId: string,
    // "dnd" reaches numbers on Nigeria's Do-Not-Disturb list; needs an approved sender ID.
    private channel: "dnd" | "generic" = "dnd",
    private baseUrl = "https://v3.api.termii.com",
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async send(to: string, text: string): Promise<SmsResult> {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/sms/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: this.apiKey,
          to,
          from: this.senderId,
          sms: text,
          type: "plain",
          channel: this.channel,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message_id?: string;
        message?: string;
      };
      if (!res.ok) return { ok: false, error: json.message ?? `Termii ${res.status}` };
      return { ok: true, id: json.message_id };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
}

export function smsProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): SmsProvider {
  const provider = (env.SMS_PROVIDER ?? "termii").toLowerCase();
  if (provider === "termii" && env.TERMII_API_KEY) {
    return new TermiiSmsProvider(
      env.TERMII_API_KEY,
      env.TERMII_SENDER_ID || "JosExpress",
      env.TERMII_CHANNEL === "generic" ? "generic" : "dnd",
      env.TERMII_BASE_URL || undefined,
    );
  }
  if (provider !== "log") {
    console.warn(`[sms] ${provider} not configured (missing API key); logging messages instead`);
  }
  return new LogSmsProvider();
}
