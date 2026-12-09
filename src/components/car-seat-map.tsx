// Top-down car seat picker. Front of the car is at the top; Nigeria drives
// on the right, so the driver sits front-left and seat 1 is front-right.

import { Check, UserRound } from "lucide-react";

type SeatState = "available" | "selected" | "taken";

const CUSHION: Record<SeatState, string> = {
  available: "bg-card border-primary/25 group-hover:border-primary/60",
  selected: "bg-accent border-accent",
  taken: "bg-muted border-border",
};
const BACKREST: Record<SeatState, string> = {
  available: "bg-primary-soft border-primary/25 group-hover:border-primary/60",
  selected: "bg-accent border-accent brightness-90",
  taken: "bg-border border-border",
};

/** One seat seen from above: cushion, backrest and headrest. */
function SeatShape({
  cushion,
  backrest,
  headrest,
  compact,
  children,
}: {
  cushion: string;
  backrest: string;
  headrest: string;
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <span className={`relative block ${compact ? "h-[60px] w-[50px]" : "h-[76px] w-[64px]"}`}>
      <span
        className={`absolute inset-x-0 top-0 bottom-3 rounded-t-[18px] rounded-b-[10px] border-2 transition-colors ${cushion}`}
      />
      <span
        className={`absolute inset-x-1 bottom-0 h-5 rounded-[10px] border-2 transition-colors ${backrest}`}
      />
      <span
        className={`absolute -bottom-1.5 left-1/2 h-2 w-6 -translate-x-1/2 rounded-full ${headrest}`}
      />
      <span className="relative z-10 grid h-full place-items-center pb-4">{children}</span>
    </span>
  );
}

function Seat({
  n,
  state,
  label,
  compact,
  onToggle,
}: {
  n: number;
  state: SeatState;
  label: string;
  compact?: boolean;
  onToggle: (n: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(n)}
      disabled={state === "taken"}
      aria-pressed={state === "selected"}
      aria-label={`${label}${state === "taken" ? ", taken" : ""}`}
      className={`group relative rounded-2xl transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
        state === "selected"
          ? "-translate-y-0.5 drop-shadow-[0_10px_14px_rgba(216,31,42,0.35)]"
          : state === "taken"
            ? "cursor-not-allowed"
            : "hover:-translate-y-0.5 active:translate-y-0"
      }`}
    >
      <SeatShape
        compact={compact}
        cushion={CUSHION[state]}
        backrest={BACKREST[state]}
        headrest={
          state === "selected" ? "bg-accent/70" : state === "taken" ? "bg-border" : "bg-primary/20"
        }
      >
        {state === "taken" ? (
          <UserRound className="h-5 w-5 text-muted-foreground/70" />
        ) : (
          <span
            className={`font-display font-bold ${compact ? "text-base" : "text-lg"} ${
              state === "selected" ? "text-accent-foreground" : "text-primary"
            }`}
          >
            {n}
          </span>
        )}
      </SeatShape>
      {state === "selected" && (
        <span className="absolute -right-1.5 -top-1.5 z-20 grid h-5 w-5 place-items-center rounded-full bg-card text-accent shadow-card ring-2 ring-accent">
          <Check className="h-3 w-3" strokeWidth={3.5} />
        </span>
      )}
    </button>
  );
}

function SteeringWheel() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 text-secondary" aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
      <path
        d="M3 11.5h6.4M14.6 11.5H21M12 14.6V21.3"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DriverSeat() {
  return (
    <div className="flex flex-col items-center gap-1" aria-label="Driver">
      <SteeringWheel />
      <SeatShape
        cushion="bg-secondary border-secondary"
        backrest="bg-secondary border-secondary brightness-75"
        headrest="bg-secondary/70"
      >
        <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-secondary-foreground/90">
          Driver
        </span>
      </SeatShape>
    </div>
  );
}

/** Car body: wheels, mirrors, lights, glass, and the cabin holding the seats. */
function CarBody({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`relative mx-auto ${wide ? "w-full max-w-[320px]" : "w-[268px]"}`}>
      {/* Wheels */}
      {["top-[17%]", "bottom-[13%]"].map((pos) => (
        <span key={pos} aria-hidden>
          <span className={`absolute -left-2 ${pos} h-16 w-3.5 rounded-md bg-foreground/85`} />
          <span className={`absolute -right-2 ${pos} h-16 w-3.5 rounded-md bg-foreground/85`} />
        </span>
      ))}
      {/* Mirrors */}
      <span aria-hidden className="absolute -left-3 top-[27%] h-4 w-4 rounded-l-full bg-primary" />
      <span aria-hidden className="absolute -right-3 top-[27%] h-4 w-4 rounded-r-full bg-primary" />

      <div className="relative rounded-[60px_60px_42px_42px] bg-gradient-to-b from-primary via-primary to-secondary px-3 pb-4 pt-4 shadow-elevated">
        {/* Headlights */}
        <span
          aria-hidden
          className="absolute left-7 top-2.5 h-2 w-9 rounded-full bg-amber-100 shadow-[0_0_12px_2px_rgba(254,243,199,0.7)]"
        />
        <span
          aria-hidden
          className="absolute right-7 top-2.5 h-2 w-9 rounded-full bg-amber-100 shadow-[0_0_12px_2px_rgba(254,243,199,0.7)]"
        />
        {/* Windscreen */}
        <div
          aria-hidden
          className="mx-2 mt-3 grid h-11 place-items-center bg-gradient-to-b from-sky-200/80 to-sky-100/30"
          style={{
            clipPath: "polygon(10% 0, 90% 0, 100% 100%, 0 100%)",
            borderRadius: "14px 14px 4px 4px",
          }}
        >
          <span className="text-[9px] font-bold uppercase tracking-[0.3em] text-primary/60">
            Front
          </span>
        </div>
        {/* Cabin */}
        <div className="mt-1.5 rounded-[26px] bg-card px-3 py-4 shadow-[inset_0_2px_8px_rgba(15,23,42,0.12)]">
          {children}
        </div>
        {/* Rear window */}
        <div
          aria-hidden
          className="mx-6 mt-1.5 h-6 bg-gradient-to-t from-sky-200/70 to-sky-100/20"
          style={{
            clipPath: "polygon(0 0, 100% 0, 92% 100%, 8% 100%)",
            borderRadius: "4px 4px 12px 12px",
          }}
        />
        {/* Tail lights */}
        <span
          aria-hidden
          className="absolute bottom-2 left-7 h-1.5 w-8 rounded-full bg-accent shadow-[0_0_10px_1px_rgba(216,31,42,0.6)]"
        />
        <span
          aria-hidden
          className="absolute bottom-2 right-7 h-1.5 w-8 rounded-full bg-accent shadow-[0_0_10px_1px_rgba(216,31,42,0.6)]"
        />
      </div>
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
      <CarBody>
        <div className="grid grid-cols-2 items-end justify-items-center">
          <DriverSeat />
          <Seat n={1} state={state(1)} label="Seat 1, front" onToggle={onToggle} />
        </div>
        <div className="my-3 h-px bg-border" aria-hidden />
        <div className="flex justify-center gap-1.5">
          {back.map((n) => (
            <Seat key={n} n={n} state={state(n)} label={`Seat ${n}, back`} onToggle={onToggle} />
          ))}
        </div>
      </CarBody>
    );
  }

  // Bigger vehicles: driver up front, then rows of four.
  const rows: number[][] = [];
  for (let n = 1; n <= capacity; n += 4) {
    rows.push(Array.from({ length: Math.min(4, capacity - n + 1) }, (_, i) => n + i));
  }
  return (
    <CarBody wide>
      <div className="mb-3 flex">
        <DriverSeat />
      </div>
      <div className="space-y-3">
        {rows.map((row, ri) => (
          <div key={ri} className="grid grid-cols-4 justify-items-center gap-1">
            {row.map((n) => (
              <Seat
                key={n}
                n={n}
                state={state(n)}
                label={`Seat ${n}`}
                compact
                onToggle={onToggle}
              />
            ))}
          </div>
        ))}
      </div>
    </CarBody>
  );
}

export function SeatLegend() {
  const swatch = (cls: string) => (
    <span className={`inline-block h-3.5 w-3 rounded-t-[5px] rounded-b-[3px] border-2 ${cls}`} />
  );
  return (
    <div className="flex flex-wrap justify-center gap-5 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        {swatch("bg-card border-primary/40")} Available
      </span>
      <span className="inline-flex items-center gap-1.5">
        {swatch("bg-accent border-accent")} Your seat
      </span>
      <span className="inline-flex items-center gap-1.5">
        {swatch("bg-muted border-border")} Taken
      </span>
    </div>
  );
}
