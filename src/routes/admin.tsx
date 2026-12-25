import { privatePage } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { RoleShell, type NavItem } from "@/components/role-shell";
import {
  LayoutDashboard,
  Building2,
  Users,
  UserCog,
  Map,
  Wallet,
  Headphones,
  ShieldCheck,
  Rocket,
  Smartphone,
  ClipboardList,
  CalendarPlus,
  Tags,
  FileText,
  Settings,
  Car,
  CalendarClock,
  Ticket,
} from "lucide-react";

const items: NavItem[] = [
  { to: "/admin/pilot", label: "Operations", icon: ClipboardList },
  { to: "/admin/bookings", label: "Bookings", icon: Ticket },
  { to: "/admin/trips", label: "Departures", icon: CalendarPlus },
  { to: "/admin/timetable", label: "Timetable", icon: CalendarClock },
  { to: "/admin/market-fares", label: "Market fares", icon: Tags },
  { to: "/admin/site-content", label: "Site content", icon: FileText },
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/setup", label: "Setup wizard", icon: Rocket },
  { to: "/admin/parks", label: "Parks", icon: Building2 },
  { to: "/admin/vehicles", label: "Vehicles", icon: Car },
  { to: "/admin/drivers", label: "Drivers", icon: Users },
  { to: "/admin/users", label: "Users", icon: UserCog },
  { to: "/admin/routes", label: "Routes", icon: Map },
  { to: "/admin/revenue", label: "Revenue", icon: Wallet },
  { to: "/admin/pwa", label: "PWA installs", icon: Smartphone },
  { to: "/admin/support", label: "Support", icon: Headphones },
  { to: "/admin/compliance", label: "Compliance", icon: ShieldCheck },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

export const Route = createFileRoute("/admin")({
  head: () => privatePage("Super admin"),
  component: () => <RoleShell role="super_admin" scope="Super Admin" items={items} />,
});
