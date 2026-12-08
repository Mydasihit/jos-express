import { supabase } from "@/integrations/supabase/client";

export type InstallEvent =
  | "prompt_shown"
  | "prompt_accepted"
  | "prompt_dismissed"
  | "installed"
  | "ios_guide_shown"
  | "push_opt_in_shown"
  | "push_opt_in_accepted"
  | "push_opt_in_denied"
  | "push_opt_in_dismissed"
  | "install_verified";

function detectPlatform(): string {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh/i.test(ua)) return "macos";
  return "other";
}

export async function trackInstallEvent(event: InstallEvent): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const { data: userRes } = await supabase.auth.getUser();
    await supabase.from("pwa_install_events").insert({
      event,
      user_id: userRes.user?.id ?? null,
      platform: detectPlatform(),
      user_agent: navigator.userAgent.slice(0, 500),
    });
  } catch {
    /* never break UI on tracking failure */
  }
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mql = window.matchMedia?.("(display-mode: standalone)");
  const iosStandalone =
    typeof navigator !== "undefined" &&
    // @ts-expect-error - iOS Safari only
    navigator.standalone === true;
  return Boolean(mql?.matches) || iosStandalone;
}

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) &&
    !/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent)
  );
}

const DISMISS_KEY = "pwa:install-dismissed-at";
const DISMISS_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export function isPromptDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markPromptDismissed(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}
