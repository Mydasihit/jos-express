import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { registerServiceWorker, activateWaitingWorker } from "./register-sw";
import { InstallPrompt } from "./InstallPrompt";
import { OfflineBanner } from "./OfflineBanner";
import { PostInstallPushOptIn } from "./PostInstallPushOptIn";
import { trackInstallEvent, isStandalone, isIos } from "./install-tracking";

export function PwaLifecycle() {
  const [online, setOnline] = useState(true);
  const offlineToastIdRef = useRef<string | number | null>(null);

  useEffect(() => {
    registerServiceWorker((waiting) => {
      toast("Update available", {
        description: "A new version of Jos Express is ready.",
        duration: Infinity,
        action: {
          label: "Refresh",
          onClick: () => activateWaitingWorker(waiting),
        },
      });
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOnline(navigator.onLine);
    const goOnline = () => {
      setOnline(true);
      if (offlineToastIdRef.current !== null) {
        toast.dismiss(offlineToastIdRef.current);
        offlineToastIdRef.current = null;
      }
      toast.success("You're back online", {
        description:
          "Booking, payments and live trip updates are working again. Any actions you took offline are being sent now.",
        duration: 4000,
      });
    };
    const goOffline = () => {
      setOnline(false);
      // Persistent, actionable toast — dismissed automatically when we go
      // back online. Sonner returns an id we can target.
      offlineToastIdRef.current = toast.warning("You're offline", {
        description:
          "Search, booking and payments need internet. Saved tickets and recent pages still work.",
        duration: Infinity,
        action: {
          label: "Retry",
          onClick: () => {
            if (navigator.onLine) goOnline();
            else window.location.reload();
          },
        },
      });
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Log every launch of the installed app once per session
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStandalone()) return;
    const key = "pwa:installed-logged";
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    void trackInstallEvent("installed");
  }, []);

  // Installation verification: confirm Add to Home Screen actually succeeded
  // by checking the PWA launch context (standalone display-mode or iOS's
  // navigator.standalone). Recorded once per device — iOS gets a dedicated
  // "install_verified" event because it never fires `appinstalled` and this
  // is the only reliable signal that Add to Home Screen worked.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStandalone()) return;
    const key = "pwa:install-verified";
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, String(Date.now()));
    } catch {
      return;
    }
    if (isIos()) {
      void trackInstallEvent("install_verified");
    }
  }, []);

  // Suppress unused warning; kept for future in-component indicators.
  void online;
  return (
    <>
      <OfflineBanner />
      <InstallPrompt />
      <PostInstallPushOptIn />
    </>
  );
}
