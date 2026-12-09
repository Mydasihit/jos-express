import { execSync } from "node:child_process";

export type TestSupabase = { url: string; anonKey: string; serviceKey: string };

let cached: TestSupabase | undefined;

/**
 * Supabase the end-to-end tests run against.
 *  - Cloud: set E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY, E2E_SUPABASE_SERVICE_ROLE_KEY.
 *  - Local: leave them unset and run `bunx supabase start`.
 * Tests create their own data on far-future dates and delete it afterwards.
 */
export function localSupabaseEnv(): TestSupabase {
  if (cached) return cached;
  if (process.env.E2E_SUPABASE_URL) {
    const env = {
      url: process.env.E2E_SUPABASE_URL,
      anonKey: process.env.E2E_SUPABASE_ANON_KEY ?? "",
      serviceKey: process.env.E2E_SUPABASE_SERVICE_ROLE_KEY ?? "",
    };
    if (!env.anonKey || !env.serviceKey) {
      throw new Error("Set E2E_SUPABASE_ANON_KEY and E2E_SUPABASE_SERVICE_ROLE_KEY too.");
    }
    cached = env;
    return env;
  }
  const raw = execSync("bunx supabase status -o json", { encoding: "utf8" });
  const s = JSON.parse(raw.slice(raw.indexOf("{")));
  cached = {
    url: s.API_URL,
    anonKey: s.ANON_KEY ?? s.PUBLISHABLE_KEY,
    serviceKey: s.SERVICE_ROLE_KEY ?? s.SECRET_KEY,
  };
  return cached;
}
