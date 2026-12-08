import { useEffect, useState } from "react";
import { Download, Share, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  isIos,
  isStandalone,
  isPromptDismissed,
  markPromptDismissed,
  trackInstallEvent,
} from "./install-tracking";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandalone() || isPromptDismissed()) return;

    // Android / desktop Chrome path
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
      void trackInstallEvent("prompt_shown");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    // Fires after native install completes (Android/desktop)
    const onInstalled = () => {
      setVisible(false);
      setDeferred(null);
      void trackInstallEvent("installed");
    };
    window.addEventListener("appinstalled", onInstalled);

    // iOS path — no beforeinstallprompt; show our banner after a short delay
    let iosTimer: ReturnType<typeof setTimeout> | null = null;
    if (isIos()) {
      iosTimer = setTimeout(() => {
        setVisible(true);
        void trackInstallEvent("prompt_shown");
      }, 4000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    markPromptDismissed();
    void trackInstallEvent("prompt_dismissed");
  };

  const install = async () => {
    if (isIos()) {
      setIosGuideOpen(true);
      void trackInstallEvent("ios_guide_shown");
      return;
    }
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      void trackInstallEvent("prompt_accepted");
    } else {
      void trackInstallEvent("prompt_dismissed");
      markPromptDismissed();
    }
    setDeferred(null);
    setVisible(false);
  };

  if (!visible && !iosGuideOpen) return null;

  return (
    <>
      {visible && (
        <div
          role="dialog"
          aria-label="Install Jos Express"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-2xl border bg-card p-4 shadow-lg sm:inset-x-auto sm:right-4"
        >
          <button
            aria-label="Dismiss install prompt"
            onClick={dismiss}
            className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3 pr-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Download className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-foreground">Install Jos Express</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Book faster, get trip alerts, and open your tickets straight from your home screen.
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={install}>
                  {isIos() ? "How to install" : "Install app"}
                </Button>
                <Button size="sm" variant="ghost" onClick={dismiss}>
                  Not now
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Dialog open={iosGuideOpen} onOpenChange={setIosGuideOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Jos Express to your Home Screen</DialogTitle>
            <DialogDescription>
              iPhone and iPad install Jos Express through Safari's share menu.
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm text-foreground">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                1
              </span>
              <span className="pt-0.5">
                Tap the{" "}
                <span className="inline-flex items-center gap-1 font-medium">
                  Share <Share className="inline h-4 w-4" />
                </span>{" "}
                button at the bottom of Safari.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                2
              </span>
              <span className="pt-0.5">
                Scroll and tap <span className="font-medium">Add to Home Screen</span>
                <Plus className="ml-1 inline h-4 w-4" />.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                3
              </span>
              <span className="pt-0.5">
                Tap <span className="font-medium">Add</span> in the top right. Jos Express will
                appear on your home screen like a regular app.
              </span>
            </li>
          </ol>
          <p className="text-xs text-muted-foreground">
            Not seeing the share button? Make sure you opened this page in Safari (not Chrome or
            in-app browsers).
          </p>
          <Button
            onClick={() => {
              setIosGuideOpen(false);
              markPromptDismissed();
            }}
          >
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
