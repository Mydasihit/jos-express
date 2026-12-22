import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { trackPageView } from "@/lib/analytics";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import "@fontsource/outfit/700.css";
import "@fontsource/outfit/800.css";

import appCss from "../styles.css?url";
// Preload the headline font so the H1 does not reflow (policy B1).
import heroFont from "@fontsource/outfit/files/outfit-latin-700-normal.woff2?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { PwaLifecycle } from "@/pwa/PwaLifecycle";
import { OneSignalBootstrap } from "@/pwa/OneSignalBootstrap";
import { setupOfflineCache, clearOfflineCache } from "@/pwa/query-persistence";
import { NOINDEX, DEFAULT_OG_IMAGE as OG_IMAGE, SITE_NAME } from "@/lib/seo";
import { applyRules, type PublicRules } from "@/lib/pilot.config";
import { getPublicRulesFn } from "@/lib/rules.functions";

const DEFAULT_DESCRIPTION =
  "Book a guaranteed intercity seat online. Pick your seat, pay securely, and board first at the park. Jos, Abuja and more.";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <meta name={NOINDEX.name} content={NOINDEX.content} />
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved. These might help:
        </p>
        <ul className="mt-4 space-y-2 text-sm font-semibold text-primary">
          <li>
            <a href="/jos-to-abuja">Book Jos to Abuja</a>
          </li>
          <li>
            <a href="/jos-to-abuja/fare">Jos to Abuja fares</a>
          </li>
          <li>
            <a href="/faq">Booking questions</a>
          </li>
          <li>
            <a href="/contact">Contact us</a>
          </li>
        </ul>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <meta name={NOINDEX.name} content={NOINDEX.content} />
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Jos Express — Jos to Abuja, your seat guaranteed" },
      {
        name: "description",
        content: DEFAULT_DESCRIPTION,
      },
      { name: "author", content: SITE_NAME },
      { name: "application-name", content: SITE_NAME },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "en_NG" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Jos Express — Jos to Abuja, your seat guaranteed" },
      { property: "og:description", content: DEFAULT_DESCRIPTION },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Jos Express: Jos to Abuja, your seat guaranteed" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Jos Express — Jos to Abuja, your seat guaranteed" },
      { name: "twitter:description", content: DEFAULT_DESCRIPTION },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "theme-color", content: "#1B2E5F" },
      { name: "format-detection", content: "telephone=no" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: SITE_NAME },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preload", href: heroFont, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "shortcut icon", href: "/favicon.ico" },
      { rel: "icon", type: "image/x-icon", sizes: "any", href: "/favicon.ico" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48.png" },
      { rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-96.png" },
      { rel: "icon", type: "image/png", sizes: "128x128", href: "/favicon-128.png" },
      { rel: "icon", type: "image/png", sizes: "196x196", href: "/favicon-196.png" },
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/__l5e/assets-v1/a0134d0d-d33a-4aad-a7fa-01bfc0af9cd7/apple-touch-icon.png",
      },
      // iOS splash screens (device-specific portrait). iOS matches on exact device metrics.
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/d787ba18-223c-4791-bbba-3ebd18c74278/splash-1290x2796.png",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/67d73452-bfc9-4615-8a81-4193a18c54b7/splash-1179x2556.png",
        media:
          "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/c91c3237-e503-44ed-8115-c7303f71b5cd/splash-1170x2532.png",
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/5b59d087-07b6-4d21-b8f0-d86337ad72a0/splash-1125x2436.png",
        media:
          "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/08f17a0a-f723-41c2-8894-b93e9bebaf67/splash-750x1334.png",
        media:
          "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/3f7e4fa4-6764-4bca-982a-f49bee2ad477/splash-2048x2732.png",
        media:
          "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/85540ecc-2f9d-442f-b8ec-2eddfae9fefd/splash-1668x2388.png",
        media:
          "(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/c4c1df41-0ca3-45d6-8b68-5b7331b1a6e4/splash-1620x2160.png",
        media:
          "(device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: "/__l5e/assets-v1/9596a6a4-3f58-44dc-a84d-a62f60199b20/splash-1536x2048.png",
        media:
          "(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
    ],
  }),
  // Business rules for every page. Never fail the app over them (offline PWA):
  // fall back to the built-in defaults.
  loader: async (): Promise<PublicRules | null> => {
    try {
      return await getPublicRulesFn();
    } catch {
      return null;
    }
  },
  staleTime: 5 * 60_000,
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  // Before any child renders, so they all read the live rules.
  applyRules(Route.useLoaderData());
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // Visitor analytics on public pages only (see lib/analytics.ts): a page view per route.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

  useEffect(() => {
    const unsub = setupOfflineCache(queryClient);
    return () => unsub();
  }, [queryClient]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      if (event === "SIGNED_OUT") {
        // Wipe persisted per-user cache (bookings/tickets) on sign-out.
        queryClient.removeQueries({ queryKey: ["my-bookings"] });
        queryClient.removeQueries({ queryKey: ["booking"] });
        clearOfflineCache();
      }
      // Fire the welcome email once per user (idempotent server-side).
      if (event === "SIGNED_IN") {
        import("@/lib/notifications.functions")
          .then((m) => m.sendWelcomeIfNeededFn())
          .catch(() => {});
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <PwaLifecycle />
      <OneSignalBootstrap />
      {/* Top of the screen, so messages never cover the action buttons on a phone. */}
      <Toaster position="top-center" duration={2500} />
    </QueryClientProvider>
  );
}
