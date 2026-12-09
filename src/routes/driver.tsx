import { createFileRoute } from "@tanstack/react-router";
import { RoleShell, type NavItem } from "@/components/role-shell";
import { LayoutDashboard, CalendarClock, Package, Car, Wallet } from "lucide-react";
import { privatePage } from "@/lib/seo";

const items: NavItem[] = [
  { to: "/driver", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/driver/trips", label: "Trips", icon: CalendarClock },
  { to: "/driver/waybills", label: "Waybills", icon: Package },
  { to: "/driver/vehicle", label: "Vehicle", icon: Car },
  { to: "/driver/earnings", label: "Earnings", icon: Wallet },
];

export const Route = createFileRoute("/driver")({
  head: () => privatePage("Driver"),
  component: () => <RoleShell role="driver" scope="Driver" items={items} />,
});
