import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatCard, DataTable } from "@/components/role-shell";
import { adminPwaFunnelFn } from "@/lib/pwa-analytics.functions";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/pwa")({
  head: () => privatePage("PWA install funnel"),
  component: AdminPwa,
});

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function AdminPwa() {
  const fn = useServerFn(adminPwaFunnelFn);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "pwa-funnel"],
    queryFn: () => fn(),
  });

  if (isLoading) {
    return (
      <>
        <PageHeader title="PWA install funnel" subtitle="Loading…" />
        <div className="p-6 text-sm text-muted-foreground">Fetching install events…</div>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        <PageHeader title="PWA install funnel" />
        <div className="p-6 text-sm text-destructive">Could not load install analytics.</div>
      </>
    );
  }

  const {
    totals,
    acceptRate,
    dismissRate,
    installRate,
    iosGuideRate,
    iosVerifyRate,
    byPlatform,
    daily,
    windowDays,
  } = data;
  const impressions = totals.prompt_shown + totals.ios_guide_shown;
  const maxDaily = Math.max(
    1,
    ...daily.map((d) => d.prompt_shown + d.installed + d.ios_guide_shown),
  );

  return (
    <>
      <PageHeader
        title="PWA install funnel"
        subtitle={`Last ${windowDays} days · ${totals.total.toLocaleString()} events tracked`}
      />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            tone="primary"
            label="Impressions"
            value={impressions.toLocaleString()}
            sub={`${totals.prompt_shown.toLocaleString()} native prompts · ${totals.ios_guide_shown.toLocaleString()} iOS guides`}
          />
          <StatCard
            tone="accent"
            label="Accepts"
            value={totals.prompt_accepted.toLocaleString()}
            sub={`${pct(acceptRate)} of prompts`}
          />
          <StatCard
            label="Dismissals"
            value={totals.prompt_dismissed.toLocaleString()}
            sub={`${pct(dismissRate)} of prompts`}
          />
          <StatCard
            tone="success"
            label="Installs (appinstalled)"
            value={totals.installed.toLocaleString()}
            sub={`${pct(installRate)} of impressions`}
          />
          <StatCard
            label="iOS guide share"
            value={pct(iosGuideRate)}
            sub="Portion of impressions on iOS"
          />
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 text-sm shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-display text-sm font-semibold">iOS install verification</p>
              <p className="text-xs text-muted-foreground">
                Confirmed Add to Home Screen launches (iOS runs in standalone display-mode).
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-2xl font-bold tracking-tight">
                {totals.install_verified.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground">
                {pct(iosVerifyRate)} of iOS guide views
              </p>
            </div>
          </div>
        </div>

        <FunnelBars totals={totals} />

        <section className="space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Daily activity
          </h2>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            {daily.length === 0 ? (
              <p className="text-sm text-muted-foreground">No install events in this window.</p>
            ) : (
              <div className="flex items-end gap-1 overflow-x-auto pb-2" style={{ height: 180 }}>
                {daily.map((d) => {
                  const total = d.prompt_shown + d.installed + d.ios_guide_shown;
                  const h = Math.max(2, Math.round((total / maxDaily) * 160));
                  return (
                    <div
                      key={d.date}
                      className="flex min-w-[14px] flex-col items-center gap-1"
                      title={`${d.date} · ${total} events`}
                    >
                      <div
                        className="flex w-3 flex-col justify-end overflow-hidden rounded-t bg-muted"
                        style={{ height: 160 }}
                      >
                        <div className="w-full bg-primary" style={{ height: h }} />
                      </div>
                      <span className="text-[9px] text-muted-foreground">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            By platform
          </h2>
          <DataTable
            rows={byPlatform.map((p) => ({ id: p.platform, ...p }))}
            columns={[
              {
                key: "platform",
                label: "Platform",
                render: (r) => <span className="font-medium capitalize">{r.platform}</span>,
              },
              {
                key: "prompt_shown",
                label: "Prompt shown",
                render: (r) => r.prompt_shown.toLocaleString(),
              },
              {
                key: "prompt_accepted",
                label: "Accepted",
                render: (r) => r.prompt_accepted.toLocaleString(),
              },
              {
                key: "prompt_dismissed",
                label: "Dismissed",
                render: (r) => r.prompt_dismissed.toLocaleString(),
              },
              {
                key: "ios_guide_shown",
                label: "iOS guide",
                render: (r) => r.ios_guide_shown.toLocaleString(),
              },
              {
                key: "install_verified",
                label: "Verified (iOS)",
                render: (r) => r.install_verified.toLocaleString(),
              },
              {
                key: "installed",
                label: "Installed",
                render: (r) => (
                  <span className="font-semibold text-success">{r.installed.toLocaleString()}</span>
                ),
              },
              {
                key: "rate",
                label: "Install rate",
                render: (r) => {
                  const imp = r.prompt_shown + r.ios_guide_shown;
                  return imp ? pct(r.installed / imp) : "—";
                },
              },
            ]}
            empty="No platform breakdown yet."
          />
        </section>
      </div>
    </>
  );
}

function FunnelBars({
  totals,
}: {
  totals: {
    prompt_shown: number;
    prompt_accepted: number;
    installed: number;
    ios_guide_shown: number;
    prompt_dismissed: number;
  };
}) {
  const impressions = totals.prompt_shown + totals.ios_guide_shown;
  const steps = [
    { label: "Impressions (prompt + iOS guide)", value: impressions, tone: "bg-primary" },
    { label: "Prompt accepted", value: totals.prompt_accepted, tone: "bg-accent" },
    { label: "Installed", value: totals.installed, tone: "bg-success" },
  ];
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Funnel
      </h2>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-card">
        {steps.map((s, i) => {
          const width = Math.round((s.value / max) * 100);
          const conv = i === 0 ? 1 : s.value / (steps[0].value || 1);
          return (
            <div key={s.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{s.label}</span>
                <span className="text-muted-foreground">
                  {s.value.toLocaleString()} {i > 0 && `· ${(conv * 100).toFixed(1)}%`}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <div className={`h-full ${s.tone}`} style={{ width: `${width}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
