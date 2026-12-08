import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { listDriverWaybillsFn } from "@/lib/waybills.functions";
import { formatNGN } from "@/lib/format";

export const Route = createFileRoute("/driver/waybills")({
  component: DriverWaybills,
});

function DriverWaybills() {
  const list = useServerFn(listDriverWaybillsFn);
  const { data: all = [] } = useQuery({ queryKey: ["driver", "waybills"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Waybills" subtitle="Parcels to carry on your route" />
      <div className="space-y-6 p-6">
        <DataTable
          rows={all}
          empty="No waybills assigned. Passengers can book on the app."
          columns={[
            {
              key: "id",
              label: "Ref",
              render: (r) => <span className="font-mono text-xs">{r.code}</span>,
            },
            { key: "route", label: "Route", render: (r) => `${r.from_city} → ${r.to_city}` },
            { key: "sender", label: "Sender", render: (r) => r.sender_name },
            { key: "receiver", label: "Receiver", render: (r) => r.receiver_name },
            { key: "fee", label: "Fee", render: (r) => formatNGN(r.fee) },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]}
        />
      </div>
    </>
  );
}
