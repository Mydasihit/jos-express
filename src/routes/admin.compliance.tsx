import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/role-shell";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/compliance")({
  component: AdminCompliance,
});

function AdminCompliance() {
  return (
    <>
      <PageHeader title="Compliance" subtitle="Licenses, insurance & inspection status" />
      <div className="p-6">
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <ShieldCheck className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Compliance tracking is coming soon</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Roadworthiness, insurance and driver-licence expiry monitoring roll out in Phase 2. For
            now, park admins verify docs manually before onboarding.
          </p>
        </div>
      </div>
    </>
  );
}
