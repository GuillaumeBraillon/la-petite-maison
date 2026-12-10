import { LayoutDashboard, Users, CalendarDays, List, MessageSquare, Wallet } from "lucide-react";
import type { Member } from "../../types";
import type { AppNavItem, AppView } from "./AppShellLayout";

export const NAV_ITEMS: AppNavItem[] = [
  { id: "dashboard", label: "Tableau de bord", mobileLabel: "Accueil", icon: <LayoutDashboard size={18} /> },
  { id: "calendar", label: "Calendrier", mobileLabel: "Calend.", icon: <CalendarDays size={18} /> },
  { id: "rentals", label: "Locations", mobileLabel: "Locations", icon: <List size={18} /> },
  { id: "members", label: "Membres", mobileLabel: "Membres", icon: <Users size={18} />, requiredRoles: ["admin", "owner"] },
  { id: "suggestions", label: "Suggestions", mobileLabel: "Idées", icon: <MessageSquare size={18} /> },
  { id: "finances", label: "Finances", mobileLabel: "Finances", icon: <Wallet size={18} />, requiredRoles: ["admin", "owner"] },
];

/** Une vue sans rôle requis est ouverte à tous ; sinon il faut un membre du bon rôle. */
export const canAccessView = (view: AppView, member: Pick<Member, "role"> | null): boolean => {
  const navItem = NAV_ITEMS.find((item) => item.id === view);
  if (!navItem?.requiredRoles) return true;
  return member !== null && navItem.requiredRoles.includes(member.role);
};

export const getAvailableNavItems = (member: Pick<Member, "role"> | null): AppNavItem[] => NAV_ITEMS.filter((item) => canAccessView(item.id, member));
