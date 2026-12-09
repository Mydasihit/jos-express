import { defineConfig, devices } from "@playwright/test";
import { localSupabaseEnv } from "./tests/e2e/local-env";

// End-to-end tests run against a LOCAL Supabase (bunx supabase start)
// and the Vite dev server pointed at it. Never against production.
const sb = localSupabaseEnv();
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false, // tests share one local database
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  projects: [{ name: "mobile-chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `bunx vite dev --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      SUPABASE_URL: sb.url,
      SUPABASE_PUBLISHABLE_KEY: sb.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: sb.serviceKey,
      VITE_SUPABASE_URL: sb.url,
      VITE_SUPABASE_PUBLISHABLE_KEY: sb.anonKey,
    },
  },
});
