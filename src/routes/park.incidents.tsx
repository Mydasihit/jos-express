import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/role-shell";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/park/incidents")({
  component: ParkIncidents,
});

function ParkIncidents() {
  return (
    <>
      <PageHeader title="Incidents" subtitle="Complaints, delays and vehicle issues" />
      <div className="p-6">
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Incident reporting is coming soon</p>
          <p className="mt-1 text-xs text-muted-foreground">
            You'll be able to log passenger complaints, delays and vehicle issues here in Phase 2.
          </p>
        </div>
      </div>
    </>
  );
}
