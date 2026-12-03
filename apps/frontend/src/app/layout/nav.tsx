import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  Braces,
  Database,
  FileInput,
  GitMerge,
  History,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LineChart,
  Lock,
  Mail,
  Play,
  Radar,
  Router,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  UserCog,
  Users,
  UsersRound,
  Workflow,
} from "lucide-react";
import type { ReactNode } from "react";

const ic = "size-[18px]";

// `requires` is a list of permission keys; the entry shows if the user holds ANY of them.
export type NavItem = { href: string; labelKey: string; icon: ReactNode; requires?: string[] };
export type NavGroup = {
  id: string;
  labelKey: string;
  icon: ReactNode;
  items: NavItem[];
  requires?: string[];
  href?: string;
  sectionLabelKey?: string;
};

export const navGroups: NavGroup[] = [
  {
    id: "overview",
    labelKey: "nav.overview",
    icon: <LayoutDashboard className={ic} />,
    href: "/",
    items: [],
  },
  {
    id: "hosts",
    labelKey: "nav.hosts",
    icon: <Server className={ic} />,
    href: "/hosts",
    items: [],
  },
  {
    id: "monitoring",
    labelKey: "nav.monitoring",
    icon: <Activity className={ic} />,
    items: [
      {
        href: "/problems",
        labelKey: "nav.problems",
        icon: <TriangleAlert className={ic} />,
      },
      {
        href: "/monitoring/latest-data",
        labelKey: "nav.latestData",
        icon: <Database className={ic} />,
      },
      { href: "/items", labelKey: "nav.items", icon: <FileInput className={ic} /> },
      { href: "/triggers", labelKey: "nav.triggers", icon: <BellRing className={ic} /> },
    ],
  },
  {
    id: "dashboard",
    labelKey: "nav.dashboard",
    icon: <LayoutGrid className={ic} />,
    items: [
      { href: "/dashboard/graphs", labelKey: "nav.graphs", icon: <LineChart className={ic} /> },
      {
        href: "/dashboard/host-metrics",
        labelKey: "nav.hostMetrics",
        icon: <Server className={ic} />,
      },
    ],
  },
  {
    id: "alerts",
    labelKey: "nav.alerts",
    icon: <BellRing className={ic} />,
    items: [
      {
        href: "/alerts/rules",
        labelKey: "nav.alertRules",
        icon: <BellRing className={ic} />,
      },
      { href: "/alerts/actions", labelKey: "nav.zabbixActions", icon: <Play className={ic} /> },
    ],
  },
  {
    id: "datacollection",
    labelKey: "nav.dataCollection",
    icon: <Workflow className={ic} />,
    items: [
      {
        href: "/data-collection/template-groups",
        labelKey: "nav.templateGroups",
        icon: <Workflow className={ic} />,
      },
      {
        href: "/data-collection/host-groups",
        labelKey: "nav.hostGroups",
        icon: <Users className={ic} />,
      },
      {
        href: "/data-collection/templates",
        labelKey: "nav.templates",
        icon: <Database className={ic} />,
      },
      {
        href: "/data-collection/maintenance",
        labelKey: "nav.maintenance",
        icon: <Settings className={ic} />,
      },
      {
        href: "/data-collection/event-correlation",
        labelKey: "nav.eventCorrelation",
        icon: <GitMerge className={ic} />,
      },
      {
        href: "/data-collection/discovery",
        labelKey: "nav.discovery",
        icon: <Radar className={ic} />,
      },
    ],
  },
  {
    id: "reports",
    labelKey: "nav.reports",
    icon: <BarChart3 className={ic} />,
    items: [
      {
        href: "/reports/availability",
        labelKey: "nav.availability",
        icon: <BarChart3 className={ic} />,
      },
      {
        href: "/reports/top-triggers",
        labelKey: "nav.topTriggers",
        icon: <TriangleAlert className={ic} />,
      },
      {
        href: "/reports/notifications",
        labelKey: "nav.alertHistory",
        icon: <Bell className={ic} />,
      },
      {
        href: "/reports/audit-log",
        labelKey: "nav.auditLog",
        icon: <ScrollText className={ic} />,
      },
      {
        href: "/reports/portal-actions",
        labelKey: "nav.portalActions",
        icon: <History className={ic} />,
      },
    ],
  },
  {
    id: "users",
    labelKey: "nav.usersGroup",
    icon: <Users className={ic} />,
    sectionLabelKey: "nav.sectionManagement",
    items: [
      { href: "/portal-users", labelKey: "nav.portalUsers", icon: <Users className={ic} /> },
      { href: "/teams", labelKey: "nav.teams", icon: <UsersRound className={ic} /> },
      {
        href: "/roles",
        labelKey: "nav.rolesPermissions",
        icon: <ShieldCheck className={ic} />,
        requires: ["roles.manage", "users.manage", "teams.manage"],
      },
    ],
  },
  {
    id: "useradmin",
    labelKey: "nav.userAdmin",
    icon: <ShieldCheck className={ic} />,
    sectionLabelKey: "nav.sectionAdministration",
    requires: ["zabbix.access"],
    items: [
      {
        href: "/zabbix-access/user-groups",
        labelKey: "nav.userGroups",
        icon: <UsersRound className={ic} />,
      },
      {
        href: "/zabbix-access/roles",
        labelKey: "nav.userRoles",
        icon: <UserCog className={ic} />,
      },
      {
        href: "/zabbix-access/api-tokens",
        labelKey: "nav.apiTokens",
        icon: <KeyRound className={ic} />,
        requires: ["platform.api_tokens"],
      },
      {
        href: "/zabbix-access/media",
        labelKey: "nav.notificationMedia",
        icon: <Mail className={ic} />,
      },
      {
        href: "/zabbix-access/authentication",
        labelKey: "nav.portalLogin",
        icon: <Lock className={ic} />,
        requires: ["platform.settings"],
      },
    ],
  },
  {
    id: "administration",
    labelKey: "nav.zabbixServer",
    icon: <SlidersHorizontal className={ic} />,
    requires: ["zabbix.infrastructure", "platform.settings"],
    items: [
      {
        href: "/administration/proxies",
        labelKey: "nav.proxies",
        icon: <Router className={ic} />,
      },
      {
        href: "/administration/proxy-groups",
        labelKey: "nav.proxyGroups",
        icon: <Workflow className={ic} />,
      },
      {
        href: "/administration/macros",
        labelKey: "nav.globalMacros",
        icon: <Braces className={ic} />,
      },
      {
        href: "/administration/housekeeping",
        labelKey: "nav.housekeeping",
        icon: <Settings className={ic} />,
      },
      {
        href: "/administration/authentication",
        labelKey: "nav.zabbixAuth",
        icon: <ShieldCheck className={ic} />,
        requires: ["platform.settings"],
      },
    ],
  },
];

const allows = (requires: string[] | undefined, permissions: string[]) =>
  !requires || requires.some((p) => permissions.includes(p));

// Groups and items visible to someone holding these permissions. A group whose items were all
// filtered out disappears; a group that never had items (Overview, Hosts) is kept as is.
export const visibleNavGroups = (permissions: string[]): NavGroup[] => {
  const out: NavGroup[] = [];
  for (const g of navGroups) {
    if (!allows(g.requires, permissions)) {
      continue;
    }
    const items = g.items.filter((i) => allows(i.requires, permissions));
    if (g.items.length > 0 && items.length === 0) {
      continue;
    }
    out.push({ ...g, items });
  }
  return out;
};
