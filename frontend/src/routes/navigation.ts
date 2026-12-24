import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  CreditCard,
  FilePenLine,
  FileText,
  FolderOpen,
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  Network,
  RefreshCw,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: string;
  phase: string;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "home",
    label: "Workspace",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
        phase: "Phase 13",
      },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      {
        id: "customers",
        label: "Customers",
        path: "/customers",
        icon: Users,
        phase: "Phase 5",
      },
      {
        id: "leads",
        label: "Leads",
        path: "/leads",
        icon: UserPlus,
        badge: "4",
        phase: "Phase 5",
      },
      {
        id: "quotations",
        label: "Quotations",
        path: "/quotations",
        icon: FileText,
        phase: "Phase 5",
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      {
        id: "issuance",
        label: "Issuance Queue",
        path: "/issuance",
        icon: ClipboardCheck,
        badge: "3",
        phase: "Phase 8",
      },
      {
        id: "policies",
        label: "Policies",
        path: "/policies",
        icon: ShieldCheck,
        phase: "Phase 8",
      },
      {
        id: "documents",
        label: "Documents",
        path: "/documents",
        icon: FolderOpen,
        phase: "Phase 7",
      },
    ],
  },
  {
    id: "servicing",
    label: "Servicing",
    items: [
      {
        id: "renewals",
        label: "Renewals",
        path: "/renewals",
        icon: RefreshCw,
        phase: "Phase 9",
      },
      {
        id: "claims",
        label: "Claims",
        path: "/claims",
        icon: LifeBuoy,
        phase: "Phase 9",
      },
      {
        id: "endorsements",
        label: "Endorsements",
        path: "/endorsements",
        icon: FilePenLine,
        phase: "Phase 9",
      },
    ],
  },
  {
    id: "accounts",
    label: "Accounts & Finance",
    items: [
      {
        id: "commissions",
        label: "Commissions",
        path: "/commissions",
        icon: HandCoins,
        phase: "Phase 10",
      },
      {
        id: "settlements",
        label: "Settlements",
        path: "/settlements",
        icon: CreditCard,
        phase: "Phase 11",
      },
      {
        id: "reports",
        label: "Reports & Audit",
        path: "/reports",
        icon: BarChart3,
        phase: "Phase 13",
      },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    items: [
      {
        id: "team",
        label: "Team & Hierarchy",
        path: "/settings/team",
        icon: Network,
        phase: "Phase 4",
      },
      {
        id: "users",
        label: "Users & Roles",
        path: "/settings/users",
        icon: UserCog,
        phase: "Phase 4",
      },
      {
        id: "platform-brokers",
        label: "Brokers (Platform)",
        path: "/platform/brokers",
        icon: Building2,
        phase: "Phase 3",
      },
      {
        id: "usage",
        label: "Credits & Usage",
        path: "/usage",
        icon: Wallet,
        phase: "Phase 12",
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
