import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type InstallEventName =
  | "prompt_shown"
  | "prompt_accepted"
  | "prompt_dismissed"
  | "installed"
  | "ios_guide_shown"
  | "install_verified";

export type PwaInstallFunnel = {
  totals: Record<InstallEventName, number> & { total: number };
  acceptRate: number;
  dismissRate: number;
  installRate: number;
  iosGuideRate: number;
  iosVerifyRate: number;
  byPlatform: Array<{
    platform: string;
    prompt_shown: number;
    prompt_accepted: number;
    prompt_dismissed: number;
    installed: number;
    ios_guide_shown: number;
    install_verified: number;
  }>;
  daily: Array<{
    date: string;
    prompt_shown: number;
    prompt_accepted: number;
    prompt_dismissed: number;
    installed: number;
    ios_guide_shown: number;
    install_verified: number;
  }>;
  windowDays: number;
};

const EVENT_NAMES: InstallEventName[] = [
  "prompt_shown",
  "prompt_accepted",
  "prompt_dismissed",
  "installed",
  "ios_guide_shown",
  "install_verified",
];

function emptyEventBucket() {
  return {
    prompt_shown: 0,
    prompt_accepted: 0,
    prompt_dismissed: 0,
    installed: 0,
    ios_guide_shown: 0,
    install_verified: 0,
  };
}

export const adminPwaFunnelFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PwaInstallFunnel> => {
    const { supabase } = context;
    const windowDays = 30;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from("pwa_install_events")
      .select("event, platform, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .limit(10000);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<{
      event: string;
      platform: string | null;
      created_at: string;
    }>;

    const totals: Record<InstallEventName, number> = {
      prompt_shown: 0,
      prompt_accepted: 0,
      prompt_dismissed: 0,
      installed: 0,
      ios_guide_shown: 0,
      install_verified: 0,
    };
    const byPlatformMap = new Map<string, ReturnType<typeof emptyEventBucket>>();
    const dailyMap = new Map<string, ReturnType<typeof emptyEventBucket>>();

    for (const r of rows) {
      const ev = r.event as InstallEventName;
      if (!EVENT_NAMES.includes(ev)) continue;
      totals[ev] += 1;

      const platform = r.platform || "unknown";
      if (!byPlatformMap.has(platform)) byPlatformMap.set(platform, emptyEventBucket());
      byPlatformMap.get(platform)![ev] += 1;

      const day = r.created_at.slice(0, 10);
      if (!dailyMap.has(day)) dailyMap.set(day, emptyEventBucket());
      dailyMap.get(day)![ev] += 1;
    }

    const impressions = totals.prompt_shown + totals.ios_guide_shown;
    const acceptRate = totals.prompt_shown > 0 ? totals.prompt_accepted / totals.prompt_shown : 0;
    const dismissRate = totals.prompt_shown > 0 ? totals.prompt_dismissed / totals.prompt_shown : 0;
    const installRate = impressions > 0 ? totals.installed / impressions : 0;
    const iosGuideRate = impressions > 0 ? totals.ios_guide_shown / impressions : 0;
    const iosVerifyRate =
      totals.ios_guide_shown > 0 ? totals.install_verified / totals.ios_guide_shown : 0;

    return {
      totals: { ...totals, total: rows.length },
      acceptRate,
      dismissRate,
      installRate,
      iosGuideRate,
      iosVerifyRate,
      byPlatform: Array.from(byPlatformMap.entries())
        .map(([platform, v]) => ({ platform, ...v }))
        .sort((a, b) => b.prompt_shown + b.installed - (a.prompt_shown + a.installed)),
      daily: Array.from(dailyMap.entries())
        .map(([date, v]) => ({ date, ...v }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      windowDays,
    };
  });
