// Minimal seat picker: a thin car outline seen from above, front at the top.
// Nigeria drives on the right, so the driver sits front-left and seat 1 front-right.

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

export function CarSeatMap({
  capacity,
  taken,
  picked,
  onToggle,
}: {
  capacity: number;
  taken: number[];
  picked: number[];
  onToggle: (n: number) => void;
}) {
  const state = (n: number): SeatState =>
    taken.includes(n) ? "taken" : picked.includes(n) ? "selected" : "available";

  // 5-seater: driver + seat 1 in front, the rest on the back bench.
  if (capacity <= 5) {
    const back = Array.from({ length: capacity - 1 }, (_, i) => i + 2);
    return (
      <CarOutline>
        <div className="flex justify-between">
          <Driver />
          <Seat n={1} state={state(1)} label="Seat 1, front" onToggle={onToggle} />
        </div>
        <div className="mt-6 flex gap-3">
          {back.map((n) => (
            <Seat key={n} n={n} state={state(n)} label={`Seat ${n}, back`} onToggle={onToggle} />
          ))}
        </div>
      </CarOutline>
    );
  }

  // Bigger vehicles: driver up front, then rows of four.
  const rows: number[][] = [];
  for (let n = 1; n <= capacity; n += 4) {
    rows.push(Array.from({ length: Math.min(4, capacity - n + 1) }, (_, i) => n + i));
  }
  return (
    <CarOutline>
      <Driver />
      <div className="mt-6 space-y-3">
        {rows.map((row, ri) => (
          <div key={ri} className="flex gap-3">
            {row.map((n) => (
              <Seat key={n} n={n} state={state(n)} label={`Seat ${n}`} onToggle={onToggle} />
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
