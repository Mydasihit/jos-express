import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/role-shell";
import { Headphones } from "lucide-react";

export const Route = createFileRoute("/admin/support")({
  component: AdminSupport,
});

function AdminSupport() {
  return (
    <>
      <PageHeader
        title="Support tickets"
        subtitle="Open issues from passengers, drivers and parks"
      />
      <div className="p-6">
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <Headphones className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Support desk is coming soon</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ticketing, refunds and dispute resolution launch in Phase 2. Reach passengers via the
            phone number on their profile in the meantime.
          </p>
        </div>
      </div>
    </>
  );
}
