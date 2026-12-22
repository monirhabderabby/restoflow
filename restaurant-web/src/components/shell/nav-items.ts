import {
  BuildingIcon,
  CalendarDaysIcon,
  ChartNoAxesColumnIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShoppingCartIcon,
  SoupIcon,
  TableIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

export const adminNav: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboardIcon, exact: true },
  { href: '/admin/finance', label: 'Finance', icon: ChartNoAxesColumnIcon },
  { href: '/admin/orders', label: 'Orders', icon: ReceiptTextIcon },
  { href: '/admin/branches', label: 'Branches', icon: BuildingIcon },
  { href: '/admin/staff', label: 'Staff', icon: UsersIcon },
  { href: '/admin/menu', label: 'Menu', icon: SoupIcon },
  { href: '/admin/tables', label: 'Tables', icon: TableIcon },
  { href: '/admin/settings', label: 'Settings', icon: SettingsIcon },
];

export const counterNav: NavItem[] = [
  { href: '/counter', label: 'New sale', icon: ShoppingCartIcon, exact: true },
  { href: '/counter/orders', label: 'Orders', icon: ClipboardListIcon },
  { href: '/counter/bookings', label: 'Bookings', icon: CalendarDaysIcon },
  { href: '/counter/tables', label: 'Tables', icon: TableIcon },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}
