import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getPushConfigFn } from "@/lib/push/config.functions";

declare global {
  interface Window {
    OneSignal?: any;
    OneSignalDeferred?: Array<(os: any) => void | Promise<void>>;
  }
}

let sdkPromise: Promise<void> | null = null;

function loadOneSignalSdk(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.OneSignal) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    const existing = document.querySelector("script[data-onesignal-sdk]");
    if (existing) return resolve();
    const s = document.createElement("script");
    s.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    s.defer = true;
    s.setAttribute("data-onesignal-sdk", "1");
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load OneSignal SDK"));
    document.head.appendChild(s);
  });
  return sdkPromise;
}

/**
 * Loads the OneSignal Web SDK, initializes it with the project App ID, and
 * links the current Supabase user id as the OneSignal external_id so we can
 * target that user from server code by their Supabase id.
 */
export function OneSignalBootstrap() {
  const getConfig = useServerFn(getPushConfigFn);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    let unsubAuth: (() => void) | null = null;

    (async () => {
      const { appId } = await getConfig().catch(() => ({ appId: null }));
      if (cancelled || !appId) return;
      await loadOneSignalSdk();
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async (OneSignal: any) => {
        try {
          await OneSignal.init({
            appId,
            serviceWorkerPath: "/OneSignalSDKWorker.js",
            serviceWorkerParam: { scope: "/" },
            notifyButton: { enable: false },
            allowLocalhostAsSecureOrigin: true,
          });
        } catch (err) {
          console.warn("[push] OneSignal init failed", err);
          return;
        }
        // Link current session (if any)
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          try {
            await OneSignal.login(data.user.id);
          } catch {
            // Push linking is best-effort; never block the app on OneSignal.
          }
        }
        // Track auth changes
        const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (event === "SIGNED_IN" && session?.user) {
            try {
              await OneSignal.login(session.user.id);
            } catch {
              // Push linking is best-effort; never block the app on OneSignal.
            }
          } else if (event === "SIGNED_OUT") {
            try {
              await OneSignal.logout();
            } catch {
              // Push linking is best-effort; never block the app on OneSignal.
            }
          }
        });
        unsubAuth = () => sub.subscription.unsubscribe();
      });
    })();

    return () => {
      cancelled = true;
      if (unsubAuth) unsubAuth();
    };
  }, [getConfig]);

  return null;
}

/**
 * Ask the browser for push permission. Safe to call from a user gesture
 * (e.g. a "Turn on notifications" button). No-op when the SDK isn't loaded.
 */
export async function requestPushPermission(): Promise<"granted" | "denied" | "unavailable"> {
  if (typeof window === "undefined" || !window.OneSignal) return "unavailable";
  try {
    await window.OneSignal.Notifications.requestPermission();
    return window.OneSignal.Notifications.permission ? "granted" : "denied";
  } catch {
    return "denied";
  }
}
