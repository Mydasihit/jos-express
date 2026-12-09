import { createFileRoute } from "@tanstack/react-router";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { Bell } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/notifications")({
  head: () => privatePage("Notifications"),
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <MobileShell>
      <MobileHeader title="Notifications" subtitle="Booking & waybill updates" />
      <div className="px-4 py-8">
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <Bell className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">You're all caught up</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Booking confirmations and waybill updates will show up here.
          </p>
        </div>
      </div>
    </MobileShell>
  );
}
