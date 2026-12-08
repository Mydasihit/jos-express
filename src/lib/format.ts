// Shared presentation helpers and static route catalog. Not data — safe on
// both client and server.

export const BOOKING_FEE = 500;

export const CITIES = ["Jos", "Abuja", "Kaduna", "Kano", "Lafia", "Makurdi", "Bauchi"];

export type CatalogRoute = {
  id: string;
  from: string;
  to: string;
  baseFare: number;
  durationHrs: number;
  status: "Active" | "Coming soon";
};

// Launch corridor + the roadmap; used only for the marketing catalog on the
// homepage. Real trips come from the database.
export const ROUTES_CATALOG: CatalogRoute[] = [
  { id: "jos-abj", from: "Jos", to: "Abuja", baseFare: 9000, durationHrs: 4, status: "Active" },
  { id: "abj-jos", from: "Abuja", to: "Jos", baseFare: 9000, durationHrs: 4, status: "Active" },
  {
    id: "jos-kad",
    from: "Jos",
    to: "Kaduna",
    baseFare: 8500,
    durationHrs: 4,
    status: "Coming soon",
  },
  {
    id: "jos-kan",
    from: "Jos",
    to: "Kano",
    baseFare: 12000,
    durationHrs: 6,
    status: "Coming soon",
  },
  {
    id: "jos-laf",
    from: "Jos",
    to: "Lafia",
    baseFare: 6500,
    durationHrs: 3,
    status: "Coming soon",
  },
  {
    id: "jos-mkd",
    from: "Jos",
    to: "Makurdi",
    baseFare: 10000,
    durationHrs: 5,
    status: "Coming soon",
  },
  {
    id: "jos-bau",
    from: "Jos",
    to: "Bauchi",
    baseFare: 7000,
    durationHrs: 3,
    status: "Coming soon",
  },
];

export const formatNGN = (n: number) => "₦" + Math.round(n).toLocaleString("en-NG");

export function formatDate(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-NG", opts ?? { dateStyle: "medium", timeStyle: "short" });
}

export function formatTime(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export function formatDay(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-NG", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function waybillFee(weightKg: number) {
  return Math.max(1500, Math.round((weightKg * 600) / 100) * 100) + BOOKING_FEE;
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
