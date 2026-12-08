// OneSignal REST client for server-side push dispatch. Best-effort: any
// failure is logged and swallowed so it never rolls back the DB write that
// triggered the notification.

type PushInput = {
  userIds: string[]; // Supabase user ids (used as OneSignal external_id)
  title: string;
  body: string;
  url?: string;
  data?: Record<string, unknown>;
};

export async function sendPush(
  input: PushInput,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const appId = process.env.ONESIGNAL_APP_ID;
  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  const recipients = input.userIds.filter(Boolean);
  if (!appId || !apiKey || recipients.length === 0) {
    return { ok: false, error: "push_not_configured_or_no_recipients" };
  }
  try {
    const res = await fetch("https://api.onesignal.com/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify({
        app_id: appId,
        target_channel: "push",
        include_aliases: { external_id: recipients },
        headings: { en: input.title },
        contents: { en: input.body },
        url: input.url,
        data: input.data ?? {},
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("[push] OneSignal error", res.status, json);
      return { ok: false, error: JSON.stringify(json?.errors ?? json) };
    }
    return { ok: true, id: json?.id };
  } catch (err) {
    console.error("[push] sendPush threw", err);
    return { ok: false, error: (err as Error).message };
  }
}
