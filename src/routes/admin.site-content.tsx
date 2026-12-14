import { FormField } from "@/components/form-field";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/role-shell";
import {
  adminDeleteFaqFn,
  adminDeleteTestimonialFn,
  adminSiteContentFn,
  adminUpdateParkSeoFn,
  adminUpdateSiteSettingsFn,
  adminUpsertFaqFn,
  adminUpsertTestimonialFn,
} from "@/lib/seo-admin.functions";

export const Route = createFileRoute("/admin/site-content")({
  component: SiteContent,
});

const KEY = ["admin", "site-content"];

function Section({
  title,
  hint,
  children,
  action,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold">{title}</h2>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function useSave<T>(fn: (a: { data: T }) => Promise<unknown>, after?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: T) => fn({ data }),
    onSuccess: () => {
      toast.success("Saved");
      after?.();
      qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function SiteContent() {
  const load = useServerFn(adminSiteContentFn);
  const { data } = useQuery({ queryKey: KEY, queryFn: () => load() });
  if (!data) return <PageHeader title="Site content" subtitle="Loading…" />;
  return (
    <>
      <PageHeader
        title="Site content"
        subtitle="FAQs, testimonials, business details and park pages. Changes show on the public pages within 5 minutes."
      />
      <div className="space-y-5 p-6">
        <Faqs data={data} />
        <Testimonials data={data} />
        <Settings data={data} />
        <Parks data={data} />
      </div>
    </>
  );
}

type Data = Awaited<ReturnType<typeof adminSiteContentFn>>;

// --------------------------------------------------------------------- FAQs

type FaqForm = {
  id?: string;
  scope: "general" | "route";
  route_id: string;
  question: string;
  answer: string;
  sort: string;
  active: boolean;
};

function Faqs({ data }: { data: Data }) {
  const [form, setForm] = useState<FaqForm | null>(null);
  const save = useSave(useServerFn(adminUpsertFaqFn), () => setForm(null));
  const del = useSave(useServerFn(adminDeleteFaqFn));
  const route = (id: string | null) => {
    const r = data.routes.find((x) => x.id === id);
    return r ? `${r.origin} → ${r.destination}` : "General";
  };
  return (
    <Section
      title="FAQs"
      hint="Answers can use {fare}, {departure}, {park}, {dropoff}, {duration}, {distance}, {cutoff} and {hold}; they fill from live data. Use the questions passengers actually ask on WhatsApp."
      action={
        <button
          onClick={() =>
            setForm({
              scope: "route",
              route_id: data.routes[0]?.id ?? "",
              question: "",
              answer: "",
              sort: "100",
              active: true,
            })
          }
          className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      }
    >
      {form && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              ...form,
              id: form.id,
              route_id: form.scope === "route" ? form.route_id : null,
              sort: Number(form.sort || 0),
            });
          }}
          className="mb-4 grid gap-3 rounded-xl border border-dashed border-primary/40 bg-primary-soft p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Shown on">
              <select
                className="input"
                value={form.scope === "general" ? "general" : form.route_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    scope: e.target.value === "general" ? "general" : "route",
                    route_id: e.target.value === "general" ? form.route_id : e.target.value,
                  })
                }
              >
                <option value="general">General (/faq)</option>
                {data.routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origin} → {r.destination}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Order">
              <input
                type="number"
                className="input"
                value={form.sort}
                onChange={(e) => setForm({ ...form, sort: e.target.value })}
                aria-label="Order"
              />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />{" "}
              Show on site
            </label>
          </div>
          <FormField label="Question">
            <input
              required
              className="input"
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
            />
          </FormField>
          <FormField label="Answer">
            <textarea
              required
              rows={3}
              className="input"
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
            />
          </FormField>
          <div className="flex gap-2">
            <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              Save
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <ul className="divide-y divide-border">
        {data.faqs.map((f) => (
          <li key={f.id} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div className={f.active ? "" : "opacity-50"}>
              <p className="text-xs text-muted-foreground">
                {route(f.route_id)} · #{f.sort}
              </p>
              <p className="font-semibold">{f.question}</p>
              <p className="text-muted-foreground">{f.answer}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                className="font-semibold text-primary"
                onClick={() =>
                  setForm({
                    id: f.id,
                    scope: f.scope as "general" | "route",
                    route_id: f.route_id ?? data.routes[0]?.id ?? "",
                    question: f.question,
                    answer: f.answer,
                    sort: String(f.sort),
                    active: f.active,
                  })
                }
              >
                Edit
              </button>
              <button
                aria-label="Delete FAQ"
                onClick={() => confirm("Delete this FAQ?") && del.mutate({ id: f.id })}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------- testimonials

type TForm = {
  id?: string;
  route_id: string;
  first_name: string;
  quote: string;
  travel_month: string;
  consent_given_at: string;
  consent_note: string;
  published: boolean;
};

function Testimonials({ data }: { data: Data }) {
  const [form, setForm] = useState<TForm | null>(null);
  const save = useSave(useServerFn(adminUpsertTestimonialFn), () => setForm(null));
  const del = useSave(useServerFn(adminDeleteTestimonialFn));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Section
      title="Testimonials"
      hint="Only with the passenger's permission. Record when and how they agreed (e.g. 'Said yes on WhatsApp to quoting first name'). No rewards for reviews."
      action={
        <button
          onClick={() =>
            setForm({
              route_id: data.routes[0]?.id ?? "",
              first_name: "",
              quote: "",
              travel_month: today.slice(0, 7),
              consent_given_at: today,
              consent_note: "",
              published: false,
            })
          }
          className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      }
    >
      {form && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ ...form, route_id: form.route_id || null });
          }}
          className="mb-4 grid gap-3 rounded-xl border border-dashed border-primary/40 bg-primary-soft p-4 sm:grid-cols-2"
        >
          <FormField label="First name">
            <input
              required
              className="input"
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
            />
          </FormField>
          <FormField label="Route">
            <select
              className="input"
              value={form.route_id}
              onChange={(e) => setForm({ ...form, route_id: e.target.value })}
            >
              {data.routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.origin} → {r.destination}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Review" className="sm:col-span-2">
            <textarea
              required
              rows={3}
              className="input"
              placeholder="Their words, unedited"
              value={form.quote}
              onChange={(e) => setForm({ ...form, quote: e.target.value })}
            />
          </FormField>
          <label className="text-xs font-medium">
            Month travelled
            <input
              required
              type="month"
              className="input mt-1"
              value={form.travel_month.slice(0, 7)}
              onChange={(e) => setForm({ ...form, travel_month: e.target.value })}
            />
          </label>
          <label className="text-xs font-medium">
            Consent given on
            <input
              required
              type="date"
              max={today}
              className="input mt-1"
              value={form.consent_given_at.slice(0, 10)}
              onChange={(e) => setForm({ ...form, consent_given_at: e.target.value })}
            />
          </label>
          <FormField label="How they agreed" className="sm:col-span-2">
            <input
              required
              className="input"
              placeholder="How they agreed"
              value={form.consent_note}
              onChange={(e) => setForm({ ...form, consent_note: e.target.value })}
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => setForm({ ...form, published: e.target.checked })}
            />{" "}
            Show on site
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              Save
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {data.testimonials.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
      <ul className="divide-y divide-border">
        {data.testimonials.map((t) => (
          <li key={t.id} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div className={t.published ? "" : "opacity-60"}>
              <p>“{t.quote}”</p>
              <p className="text-xs text-muted-foreground">
                {t.first_name}, {t.travel_month.slice(0, 7)} · consent{" "}
                {t.consent_given_at.slice(0, 10)}: {t.consent_note}
                {t.published ? "" : " · hidden"}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                className="font-semibold text-primary"
                onClick={() =>
                  setForm({
                    id: t.id,
                    route_id: t.route_id ?? "",
                    first_name: t.first_name,
                    quote: t.quote,
                    travel_month: t.travel_month,
                    consent_given_at: t.consent_given_at,
                    consent_note: t.consent_note,
                    published: t.published,
                  })
                }
              >
                Edit
              </button>
              <button
                aria-label="Delete testimonial"
                onClick={() => confirm("Delete this testimonial?") && del.mutate({ id: t.id })}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------ site settings

function Settings({ data }: { data: Data }) {
  const s = data.settings;
  const save = useSave(useServerFn(adminUpdateSiteSettingsFn));
  const [f, setF] = useState({
    legal_name: s?.legal_name ?? "Yaries Digital Labs Ltd",
    phone_display: s?.phone_display ?? "",
    whatsapp: s?.whatsapp ?? "",
    email: s?.email ?? "",
    address: s?.address ?? "",
    same_as: (s?.same_as ?? []).join("\n"),
    google_review_url: s?.google_review_url ?? "",
    dropoff_points: JSON.stringify(s?.dropoff_points ?? [], null, 2),
  });
  return (
    <Section
      title="Business details"
      hint="Used on every page, in structured data and in llms.txt. Keep them identical to your Google Business Profile."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let dropoffs;
          try {
            dropoffs = JSON.parse(f.dropoff_points);
          } catch {
            toast.error("Drop-off points must be valid JSON");
            return;
          }
          save.mutate({
            ...f,
            same_as: f.same_as.split(/\s+/).filter(Boolean),
            google_review_url: f.google_review_url.trim() || null,
            dropoff_points: dropoffs,
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <label className="text-xs font-medium">
          Legal name
          <input
            required
            className="input mt-1"
            value={f.legal_name}
            onChange={(e) => setF({ ...f, legal_name: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium">
          Phone (as shown)
          <input
            required
            className="input mt-1"
            value={f.phone_display}
            onChange={(e) => setF({ ...f, phone_display: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium">
          WhatsApp (234…)
          <input
            required
            className="input mt-1"
            value={f.whatsapp}
            onChange={(e) => setF({ ...f, whatsapp: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium">
          Email
          <input
            type="email"
            className="input mt-1"
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium sm:col-span-2">
          Address
          <input
            className="input mt-1"
            value={f.address}
            onChange={(e) => setF({ ...f, address: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium">
          Social profiles (one link per line)
          <textarea
            rows={3}
            className="input mt-1"
            value={f.same_as}
            onChange={(e) => setF({ ...f, same_as: e.target.value })}
          />
        </label>
        <label className="text-xs font-medium">
          Google review link
          <input
            type="url"
            className="input mt-1"
            value={f.google_review_url}
            onChange={(e) => setF({ ...f, google_review_url: e.target.value })}
            placeholder="https://g.page/r/…/review"
          />
        </label>
        <label className="text-xs font-medium sm:col-span-2">
          Drop-off points (JSON: name, city, details, onward)
          <textarea
            rows={6}
            className="input mt-1 font-mono text-xs"
            value={f.dropoff_points}
            onChange={(e) => setF({ ...f, dropoff_points: e.target.value })}
          />
        </label>
        <div>
          <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Save details
          </button>
        </div>
      </form>
    </Section>
  );
}

// -------------------------------------------------------------------- parks

function Parks({ data }: { data: Data }) {
  const [id, setId] = useState(data.parks[0]?.id ?? "");
  const park = data.parks.find((p) => p.id === id);
  const save = useSave(useServerFn(adminUpdateParkSeoFn));
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!park) return;
    setF({
      slug: park.slug ?? "",
      address: park.address,
      lat: park.lat?.toString() ?? "",
      lng: park.lng?.toString() ?? "",
      directions: park.directions ?? "",
      what_to_bring: park.what_to_bring ?? "",
      opening_hours: park.opening_hours ?? "",
      photos: (park.photos ?? []).join("\n"),
    });
  }, [park]);
  if (!park) return null;
  const field = (k: string, label: string, rows?: number) => (
    <label className="text-xs font-medium">
      {label}
      {rows ? (
        <textarea
          rows={rows}
          className="input mt-1"
          value={f[k] ?? ""}
          onChange={(e) => setF({ ...f, [k]: e.target.value })}
        />
      ) : (
        <input
          className="input mt-1"
          value={f[k] ?? ""}
          onChange={(e) => setF({ ...f, [k]: e.target.value })}
        />
      )}
    </label>
  );
  return (
    <Section
      title="Park pages"
      hint="Exact address, map pin, directions and real photos. Address must match the Google Business Profile."
    >
      <FormField label="Park" className="mb-3">
        <select className="input" value={id} onChange={(e) => setId(e.target.value)}>
          {data.parks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({
            id: park.id,
            slug: f.slug,
            address: f.address,
            lat: f.lat ? Number(f.lat) : null,
            lng: f.lng ? Number(f.lng) : null,
            directions: f.directions,
            what_to_bring: f.what_to_bring,
            opening_hours: f.opening_hours,
            photos: (f.photos ?? "").split(/\s+/).filter(Boolean),
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        {field("slug", "URL slug (/parks/…)")}
        {field("address", "Address")}
        {field("lat", "Latitude")}
        {field("lng", "Longitude")}
        {field("directions", "How to get there", 3)}
        {field("what_to_bring", "What to bring", 3)}
        {field("opening_hours", "Opening hours (e.g. Mo-Su 06:00-20:00)")}
        {field("photos", "Photo links (one per line)", 3)}
        <div>
          <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Save park
          </button>
        </div>
      </form>
    </Section>
  );
}
