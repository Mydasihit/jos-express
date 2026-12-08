import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { isStandalone, trackInstallEvent } from "./install-tracking";
import { requestPushPermission } from "./OneSignalBootstrap";

const OPTIN_KEY = "pwa:push-opt-in-prompted";

function alreadyPrompted(): boolean {
  try {
    return window.localStorage.getItem(OPTIN_KEY) === "1";
  } catch {
    return false;
  }
}

function markPrompted(): void {
  try {
    window.localStorage.setItem(OPTIN_KEY, "1");
  } catch {
    /* ignore */
  }
}

function pushAlreadyDecided(): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) return true;
  return Notification.permission !== "default";
}

/**
 * One-time post-install prompt: after `appinstalled` fires (Android/desktop)
 * or on first launch in standalone mode (iOS/PWA relaunch), asks the user
 * to enable booking push notifications and records the outcome.
 */
export function PostInstallPushOptIn() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (alreadyPrompted() || pushAlreadyDecided()) return;

    const show = () => {
      if (alreadyPrompted() || pushAlreadyDecided()) return;
      setOpen(true);
      void trackInstallEvent("push_opt_in_shown");
    };

    // Android / desktop: appinstalled fires right after install.
    const onInstalled = () => {
      // Small delay so it doesn't collide with the browser's own install UI.
      setTimeout(show, 1200);
    };
    window.addEventListener("appinstalled", onInstalled);

    // iOS / already-installed relaunch: no appinstalled event, but the app
    // now runs standalone. Show once on that first standalone launch.
    let iosTimer: ReturnType<typeof setTimeout> | null = null;
    if (isStandalone()) {
      iosTimer = setTimeout(show, 1500);
    }

    return () => {
      window.removeEventListener("appinstalled", onInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  const enable = async () => {
    setBusy(true);
    const result = await requestPushPermission();
    setBusy(false);
    markPrompted();
    setOpen(false);
    if (result === "granted") {
      void trackInstallEvent("push_opt_in_accepted");
    } else {
      void trackInstallEvent("push_opt_in_denied");
    }
  };

  const dismiss = () => {
    markPrompted();
    setOpen(false);
    void trackInstallEvent("push_opt_in_dismissed");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : dismiss())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BellRing className="h-6 w-6" />
          </div>
          <DialogTitle className="text-center">Turn on booking alerts?</DialogTitle>
          <DialogDescription className="text-center">
            Get notified when your booking is confirmed, when it's time to head to the park, and
            when your trip departs or changes.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button onClick={enable} disabled={busy} className="w-full">
            {busy ? "Enabling…" : "Enable notifications"}
          </Button>
          <Button variant="ghost" onClick={dismiss} disabled={busy} className="w-full">
            Not now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
