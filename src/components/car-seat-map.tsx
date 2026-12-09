// Minimal seat picker: a thin car outline seen from above, front at the top.
// Nigeria drives on the right, so the driver sits front-left and seat 1 front-right.

type SeatState = "available" | "selected" | "taken";

const SEAT: Record<SeatState, string> = {
  available: "border-border bg-card text-foreground hover:border-primary",
  selected: "border-primary bg-primary text-primary-foreground",
  taken: "border-transparent bg-muted text-muted-foreground/50 cursor-not-allowed",
};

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
      className={`grid h-14 w-14 place-items-center rounded-t-2xl rounded-b-md border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${SEAT[state]}`}
    >
      {state === "taken" ? "–" : n}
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
    <div
      className="grid h-14 w-14 place-items-center rounded-t-2xl rounded-b-md border border-dashed border-border text-muted-foreground"
      aria-label="Driver"
    >
      <SteeringWheel />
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
  const swatch = (cls: string) => (
    <span className={`inline-block h-3 w-3 rounded-t-[5px] rounded-b-[2px] border ${cls}`} />
  );
  return (
    <div className="flex flex-wrap justify-center gap-5 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        {swatch("border-border bg-card")} Available
      </span>
      <span className="inline-flex items-center gap-1.5">
        {swatch("border-primary bg-primary")} Selected
      </span>
      <span className="inline-flex items-center gap-1.5">
        {swatch("border-transparent bg-muted")} Taken
      </span>
    </div>
  );
}
