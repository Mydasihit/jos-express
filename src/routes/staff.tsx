import { createFileRoute } from "@tanstack/react-router";
import { RoleShell, type NavItem } from "@/components/role-shell";
import { LayoutDashboard, UserPlus, QrCode, FileText, Package } from "lucide-react";

const items: NavItem[] = [
  { to: "/staff", label: "Today", icon: LayoutDashboard, exact: true },
  { to: "/staff/walkin", label: "Walk-in booking", icon: UserPlus },
  { to: "/staff/checkin", label: "Check-in", icon: QrCode },
  { to: "/staff/manifest", label: "Manifest", icon: FileText },
  { to: "/staff/waybills", label: "Waybills", icon: Package },
];

export const Route = createFileRoute("/staff")({
  head: () => ({ meta: [{ title: "Park staff — Jos Express" }] }),
  component: () => <RoleShell role="staff" scope="Park Staff" items={items} />,
});
