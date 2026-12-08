import type { QueryClient } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { persistQueryClient } from "@tanstack/react-query-persist-client";

// Query keys we cache offline with stale-while-revalidate.
// Matches queryKey prefixes used across the app.
const OFFLINE_KEYS = new Set(["trips", "my-bookings", "booking"]);

const ONE_HOUR = 1000 * 60 * 60;
const ONE_DAY = ONE_HOUR * 24;

export function setupOfflineCache(queryClient: QueryClient): () => void {
  if (typeof window === "undefined") return () => {};

  // Per-key SWR defaults: serve cache immediately, revalidate in the background.
  queryClient.setQueryDefaults(["trips"], {
    staleTime: 1000 * 60 * 2, // 2 min — trip search results
    gcTime: ONE_HOUR,
    refetchOnMount: "always",
    refetchOnReconnect: "always",
  });
  queryClient.setQueryDefaults(["my-bookings"], {
    staleTime: 1000 * 60, // 1 min — my bookings list
    gcTime: ONE_DAY,
    refetchOnMount: "always",
    refetchOnReconnect: "always",
  });
  queryClient.setQueryDefaults(["booking"], {
    staleTime: 1000 * 30, // 30s — individual ticket (status can change)
    gcTime: ONE_DAY * 7, // keep tickets available offline for a week
    refetchOnMount: "always",
    refetchOnReconnect: "always",
  });

  let storage: Storage | undefined;
  try {
    storage = window.localStorage;
    // probe
    storage.setItem("jos.persist.probe", "1");
    storage.removeItem("jos.persist.probe");
  } catch {
    return () => {};
  }

  const persister = createSyncStoragePersister({
    storage,
    key: "jos.query-cache.v1",
    throttleTime: 1000,
  });

  const [unsubscribe] = persistQueryClient({
    queryClient,
    persister,
    maxAge: ONE_DAY * 7,
    buster: "v1",
    dehydrateOptions: {
      shouldDehydrateQuery: (q) => {
        const first = q.queryKey[0];
        if (typeof first !== "string" || !OFFLINE_KEYS.has(first)) return false;
        // only persist successful fetches
        return q.state.status === "success";
      },
    },
  });

  return unsubscribe;
}

export function clearOfflineCache() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("jos.query-cache.v1");
  } catch {
    // ignore
  }
}
