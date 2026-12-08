import { createServerFn } from "@tanstack/react-start";

// Exposes the (publishable) OneSignal App ID to the browser so the SDK can
// initialize. Returns null when push isn't configured — callers should
// silently no-op.
export const getPushConfigFn = createServerFn({ method: "GET" }).handler(async () => {
  const appId = process.env.ONESIGNAL_APP_ID ?? null;
  return { appId };
});
