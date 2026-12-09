import { privatePage } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { RoleShell, type NavItem } from "@/components/role-shell";
import {
  LayoutDashboard,
  Users,
  Car,
  Headphones,
  CalendarClock,
  Wallet,
  AlertTriangle,
} from "lucide-react";

const items: NavItem[] = [
  { to: "/park", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/park/drivers", label: "Drivers", icon: Users },
  { to: "/park/vehicles", label: "Vehicles", icon: Car },
  { to: "/park/staff", label: "Staff", icon: Headphones },
  { to: "/park/departures", label: "Departures", icon: CalendarClock },
  { to: "/park/revenue", label: "Revenue", icon: Wallet },
  { to: "/park/incidents", label: "Incidents", icon: AlertTriangle },
];

export const Route = createFileRoute("/park")({
  head: () => privatePage("Park admin"),
  component: () => <RoleShell role="park_admin" scope="Park Admin" items={items} />,
});
