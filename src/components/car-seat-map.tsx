// Seat picker seen from above, front at the top: the classic car outline for a
// 5-seater, a plain outline with rows for anything bigger.
// Nigeria drives on the right, so the driver sits front-left and seat 1 front-right.

import { defaultLayout, seatRows, type SeatLayout } from "@/lib/pilot.config";

type SeatState = "available" | "selected" | "taken";

// Fill/stroke per state, applied to the seat drawing below.
const SEAT: Record<SeatState, string> = {
  available: "fill-card stroke-border text-foreground group-hover:stroke-primary",
  selected: "fill-primary stroke-primary-foreground/35 text-primary-foreground",
  taken: "fill-muted stroke-card text-muted-foreground/50",
};

/**
 * A car seat seen from above, front at the top: the cushion, a bolster on
 * each side and the backrest across the back.
 */
function SeatShape({ cls, dashed }: { cls: string; dashed?: boolean }) {
  return (
    <svg
      viewBox="0 0 48 56"
      className={`absolute inset-0 h-full w-full transition-colors ${cls}`}
      strokeWidth="1.5"
      strokeDasharray={dashed ? "3 3" : undefined}
      aria-hidden
    >
      <rect x="1.5" y="12" width="7" height="30" rx="3.5" />
      <rect x="39.5" y="12" width="7" height="30" rx="3.5" />
      <rect x="8" y="4" width="32" height="38" rx="9" />
      <rect x="4" y="42" width="40" height="11" rx="5.5" />
    </svg>
  );
}

function Seat({
  n,
  state,
  label,
  onToggle,
}: {
  n: number;
  state: SeatState;
  label: string;
  onToggle: (n: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(n)}
      disabled={state === "taken"}
      aria-pressed={state === "selected"}
      aria-label={`${label}${state === "taken" ? ", taken" : ""}`}
      className="group relative h-[62px] w-[53px] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed"
    >
      <SeatShape cls={SEAT[state]} />
      <span
        className={`relative grid h-full place-items-center pb-3 text-sm font-semibold ${SEAT[state]}`}
      >
        {state === "taken" ? "–" : n}
      </span>
    </button>
  );
}

function SteeringWheel() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path
        d="M3.5 11.5h6.5M14 11.5h6.5M12 14v7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Driver() {
  return (
    <div className="relative h-[62px] w-[53px]" aria-label="Driver">
      <SeatShape cls="fill-none stroke-border" dashed />
      <span className="relative grid h-full place-items-center pb-3 text-muted-foreground">
        <SteeringWheel />
      </span>
    </div>
  );
}

function CarOutline({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-fit rounded-[44px] border border-border px-6 pb-6 pt-8">
      <p className="mb-5 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
        Front
      </p>
      {children}
    </div>
  );
}

/**
 * A simple car seen from above (front at the top): body outline, four
 * wheels, windscreen and rear window. Seats sit inside the cabin.
 */
function CarBody({ front, back }: { front: React.ReactNode; back: React.ReactNode }) {
  return (
    <div className="relative mx-auto h-[400px] w-[240px]">
      <svg
        viewBox="0 0 240 400"
        className="absolute inset-0 h-full w-full fill-none stroke-border"
        strokeWidth="1.5"
        strokeLinecap="round"
        aria-hidden
      >
        {/* Wheels */}
        <rect x="6" y="78" width="10" height="44" rx="4" className="fill-border stroke-none" />
        <rect x="224" y="78" width="10" height="44" rx="4" className="fill-border stroke-none" />
        <rect x="6" y="282" width="10" height="44" rx="4" className="fill-border stroke-none" />
        <rect x="224" y="282" width="10" height="44" rx="4" className="fill-border stroke-none" />
        {/* Body */}
        <path
          d="M120 6 C178 6 214 18 218 70 L220 330 C220 378 190 394 120 394 C50 394 20 378 20 330 L22 70 C26 18 62 6 120 6 Z"
          className="fill-card"
        />
        {/* Windscreen and rear window */}
        <path d="M44 112 Q120 88 196 112" />
        <path d="M48 352 Q120 370 192 352" />
      </svg>
      <p className="absolute inset-x-0 top-[44px] text-center text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
        Front
      </p>
      <div className="absolute inset-x-[44px] top-[128px] flex justify-between">{front}</div>
      <div className="absolute inset-x-0 top-[232px] flex justify-center gap-[10px]">{back}</div>
    </div>
  );
}
export function CarSeatMap({
  capacity,
  taken,
  picked,
  onToggle,
  layout,
}: {
  capacity: number;
  taken: number[];
  picked: number[];
  onToggle: (n: number) => void;
  /** From the departure's vehicle; omitted means the default for the seat count. */
  layout?: SeatLayout | null;
}) {
  const state = (n: number): SeatState =>
    taken.includes(n) ? "taken" : picked.includes(n) ? "selected" : "available";
  const l = layout ?? defaultLayout(capacity);
  const { front, rows } = seatRows(capacity, l);

  // The classic car: driver + one seat in front, one back bench (as before).
  if (front.length === 1 && rows.length <= 1 && (rows[0]?.length ?? 0) <= 4) {
    return (
      <CarBody
        front={
          <>
            <Driver />
            <Seat n={1} state={state(1)} label="Seat 1, front" onToggle={onToggle} />
          </>
        }
        back={(rows[0] ?? []).map((n) => (
          <Seat key={n} n={n} state={state(n)} label={`Seat ${n}, back`} onToggle={onToggle} />
        ))}
      />
    );
  }

  // Anything bigger: driver row, then rows; an aisle splits rows of 4 or more.
  const split = (row: number[]) => {
    if (l.perRow < 4) return [row];
    const left = Math.floor(l.perRow / 2);
    return [row.slice(0, left), row.slice(left)];
  };
  return (
    <CarOutline>
      <div className="flex justify-between gap-3">
        <Driver />
        <div className="flex gap-3">
          {front.map((n) => (
            <Seat key={n} n={n} state={state(n)} label={`Seat ${n}, front`} onToggle={onToggle} />
          ))}
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {rows.map((row, ri) => (
          <div key={ri} className="flex justify-between gap-6">
            {split(row).map((part, pi) => (
              <div key={pi} className="flex gap-3">
                {part.map((n) => (
                  <Seat
                    key={n}
                    n={n}
                    state={state(n)}
                    label={`Seat ${n}, row ${ri + 1}`}
                    onToggle={onToggle}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </CarOutline>
  );
}
export function SeatLegend() {
  const item = (state: SeatState, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className="relative inline-block h-[17px] w-[14px]">
        <SeatShape cls={SEAT[state]} />
      </span>
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap justify-center gap-5 text-[11px] text-muted-foreground">
      {item("available", "Available")}
      {item("selected", "Selected")}
      {item("taken", "Taken")}
    </div>
  );
}
