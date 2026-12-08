import { useEffect, useState } from "react";

/**
 * Reactively tracks `navigator.onLine`. Returns `true` during SSR and the
 * initial render (optimistic) to avoid hydration mismatches, then updates
 * on the first client effect.
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return online;
}
