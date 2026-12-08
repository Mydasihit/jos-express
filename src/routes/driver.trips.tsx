import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { listDriverTripsFn, setTripStatusFn } from "@/lib/drivers.functions";
import { formatNGN, formatDate, formatTime } from "@/lib/format";

export const Route = createFileRoute("/driver/trips")({
  component: DriverTrips,
});

function DriverTrips() {
  const qc = useQueryClient();
  const list = useServerFn(listDriverTripsFn);
  const update = useServerFn(setTripStatusFn);
  const { data: trips = [] } = useQuery({ queryKey: ["driver", "trips"], queryFn: () => list() });
  const mut = useMutation({
    mutationFn: (v: {
      tripId: string;
      status: "scheduled" | "boarding" | "departed" | "completed" | "cancelled";
    }) => update({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["driver", "trips"] }),
  });

  const nextStatus = (s: string): "boarding" | "departed" | "completed" | null => {
    if (s === "scheduled") return "boarding";
    if (s === "boarding") return "departed";
    if (s === "departed") return "completed";
    return null;
  };

  return (
    <>
      <PageHeader title="Trips" subtitle="Manage your scheduled departures" />
      <div className="space-y-6 p-6">
        <DataTable
          rows={trips}
          columns={[
            {
              key: "route",
              label: "Route",
              render: (r) => (
                <span className="font-semibold">
                  {r.from} → {r.to}
                </span>
              ),
            },
            {
              key: "date",
              label: "Date",
              render: (r) => formatDate(r.depart_at, { dateStyle: "medium" }),
            },
            { key: "dep", label: "Depart", render: (r) => formatTime(r.depart_at) },
            { key: "arr", label: "Arrive", render: (r) => formatTime(r.arrive_at) },
            { key: "seats", label: "Seats sold", render: (r) => `${r.seats_taken}/${r.capacity}` },
            { key: "fare", label: "Fare", render: (r) => formatNGN(r.fare) },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
            {
              key: "action",
              label: "",
              render: (r) => {
                const next = nextStatus(r.status);
                if (!next) return null;
                return (
                  <button
                    onClick={() => mut.mutate({ tripId: r.id, status: next })}
                    disabled={mut.isPending}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    Mark {next}
                  </button>
                );
              },
            },
          ]}
        />
      </div>
    </>
  );
}
