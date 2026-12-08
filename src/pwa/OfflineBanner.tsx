import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";

/**
 * Slim persistent banner across the top of the app while the browser is
 * offline. Complements the transient sonner toast in PwaLifecycle by giving
 * the user a permanent, unmissable indicator plus a retry affordance.
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-xs font-medium text-amber-950 shadow-sm sm:text-sm"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      <span>You're offline. Some features are unavailable.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="ml-2 rounded-md bg-amber-950/10 px-2 py-0.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-950/20"
      >
        Retry
      </button>
    </div>
  );
}
