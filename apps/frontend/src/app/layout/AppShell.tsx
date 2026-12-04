"use client";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Sun,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PropsWithChildren } from "react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type Problem, type StoredNotif } from "../api";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeContext";
import { SOUND_PRESETS } from "./alertSounds";
import { CommandPalette } from "./CommandPalette";
import { NotifCard, NotificationCenter } from "./NotificationCenter";
import { NotificationSettingsDialog } from "./NotificationSettingsDialog";
import { type NavGroup, visibleNavGroups } from "./nav";
import { useAlertPolling } from "./useAlertPolling";
import { useNotificationSettings } from "./useNotificationSettings";
import { useSoundSettings } from "./useSoundSettings";

const topBarHeight = 48;

// ── Top bar ───────────────────────────────────────────────────────────

const AlertSoundMenu = ({
  open,
  onOpenChange,
  anchor,
  notificationsEnabled,
  toggleNotifications,
  soundEnabled,
  toggleSound,
  desktopNotifEnabled,
  toggleDesktopNotif,
  desktopNotifPersistentEnabled,
  toggleDesktopNotifPersistent,
  soundPreset,
  selectSoundPreset,
  customSounds,
  previewingKey,
  handlePreview,
  handleDeleteCustomSound,
  customFileInputRef,
  onOpenNotificationSettings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: React.ReactNode;
  notificationsEnabled: boolean;
  toggleNotifications: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  desktopNotifEnabled: boolean;
  toggleDesktopNotif: () => void;
  desktopNotifPersistentEnabled: boolean;
  toggleDesktopNotifPersistent: () => void;
  soundPreset: string;
  selectSoundPreset: (key: string) => void;
  customSounds: { id: string; name: string }[];
  previewingKey: string | null;
  handlePreview: (key: string) => void;
  handleDeleteCustomSound: (id: string) => void;
  customFileInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenNotificationSettings: () => void;
}) => {
  const desktopNotifSupported = typeof window !== "undefined" && "Notification" in window;
  const desktopNotifDenied = desktopNotifSupported && Notification.permission === "denied";
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>{anchor}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            toggleNotifications();
          }}
          className="items-start justify-between gap-3"
          title="Master switch: when off, no popups, sound, desktop notifications or new history entries"
        >
          <span>
            Notifications
            <span className="block text-xs font-normal text-text-muted">
              {notificationsEnabled
                ? "Popups, sound and history"
                : "Off — nothing will pop up or ring"}
            </span>
          </span>
          <Switch checked={notificationsEnabled} aria-label="Notifications" />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!notificationsEnabled}
          onSelect={(e) => {
            e.preventDefault();
            toggleSound();
          }}
          className="justify-between"
        >
          Alert sound
          <Switch checked={soundEnabled} />
        </DropdownMenuItem>
        {desktopNotifSupported && (
          <DropdownMenuItem
            disabled={desktopNotifDenied || !notificationsEnabled}
            onSelect={(e) => {
              e.preventDefault();
              if (!(desktopNotifDenied || !notificationsEnabled)) toggleDesktopNotif();
            }}
            className="justify-between"
          >
            Desktop notifications
            <Switch checked={desktopNotifEnabled} />
          </DropdownMenuItem>
        )}
        {desktopNotifSupported && (
          <DropdownMenuItem
            disabled={!(desktopNotifEnabled && notificationsEnabled)}
            onSelect={(e) => {
              e.preventDefault();
              if (desktopNotifEnabled && notificationsEnabled) toggleDesktopNotifPersistent();
            }}
            className="justify-between"
            title="Default for groups with no rule in Notification settings — keeps the popup on screen until dismissed instead of auto-vanishing"
          >
            Keep notifications on screen
            <Switch checked={desktopNotifPersistentEnabled} />
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {Object.entries(SOUND_PRESETS).map(([key, preset]) => (
          <DropdownMenuItem
            key={key}
            onSelect={(e) => {
              e.preventDefault();
              selectSoundPreset(key);
            }}
            className={cn("justify-between pr-1", key === soundPreset && "bg-surface-raised")}
          >
            {preset.label}
            <button
              type="button"
              aria-label={previewingKey === key ? "Stop preview" : "Play preview"}
              onClick={(e) => {
                e.stopPropagation();
                handlePreview(key);
              }}
              className="cursor-pointer rounded p-1 text-text-faint hover:text-text"
            >
              {previewingKey === key ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
            </button>
          </DropdownMenuItem>
        ))}
        {customSounds.length > 0 && <DropdownMenuSeparator />}
        {customSounds.map((s) => (
          <DropdownMenuItem
            key={s.id}
            onSelect={(e) => {
              e.preventDefault();
              selectSoundPreset(s.id);
            }}
            className={cn(
              "justify-between gap-1 pr-1",
              s.id === soundPreset && "bg-surface-raised",
            )}
          >
            <span className="flex-1 truncate">{s.name}</span>
            <button
              type="button"
              aria-label={previewingKey === s.id ? "Stop preview" : "Play preview"}
              onClick={(e) => {
                e.stopPropagation();
                handlePreview(s.id);
              }}
              className="cursor-pointer rounded p-1 text-text-faint hover:text-text"
            >
              {previewingKey === s.id ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              aria-label={`Delete ${s.name}`}
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteCustomSound(s.id);
              }}
              className="cursor-pointer rounded p-1 text-text-faint hover:text-danger"
            >
              <X className="size-3.5" />
            </button>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            customFileInputRef.current?.click();
          }}
          className="gap-2 text-text-muted"
        >
          <Upload className="size-4" />
          Upload sound…
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            onOpenNotificationSettings();
          }}
          className="gap-2 text-text-muted"
        >
          <SlidersHorizontal className="size-4" />
          Notification settings…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const HealthIndicator = ({
  health,
  t,
}: {
  health: { ok: boolean; zabbix: boolean } | null;
  t: (key: string) => string;
}) => {
  const items: Array<{ label: string; ok: boolean | null }> = [
    { label: t("health.backend"), ok: health?.ok ?? null },
    { label: t("health.zabbix"), ok: health?.zabbix ?? null },
  ];
  return (
    <div className="hidden items-center gap-3 px-1 sm:flex">
      {items.map(({ label, ok }) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <div className="flex cursor-default items-center gap-1.5">
              <span
                className={cn(
                  "size-[7px] rounded-full",
                  ok === null ? "bg-text-faint" : ok ? "bg-success" : "bg-danger",
                )}
              />
              <span className="text-[0.7rem] text-text-muted">{label}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {label}: {ok === null ? "unknown" : ok ? "online" : "offline"}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
};

const UserMenu = ({
  user,
  initials,
  logout,
  t,
}: {
  user: { display_name?: string; username: string; roles?: string[] };
  initials: string;
  logout: () => void;
  t: (key: string, opts?: { defaultValue: string }) => string;
}) => (
  <DropdownMenu>
    <Tooltip>
      <TooltipTrigger asChild>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${user.display_name || user.username} — account menu`}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent-soft text-[0.625rem] font-semibold tracking-wide text-accent"
          >
            {initials}
          </button>
        </DropdownMenuTrigger>
      </TooltipTrigger>
      <TooltipContent>{user.display_name || user.username}</TooltipContent>
    </Tooltip>
    <DropdownMenuContent align="end" className="min-w-[190px]">
      <div className="px-2 py-1.5">
        <p className="truncate text-sm font-semibold text-text">
          {user.display_name || user.username}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {(user.roles ?? []).map((r) => (
            <Badge
              key={r}
              variant={r === "root" ? "danger" : r === "team_lead" ? "accent" : "neutral"}
            >
              {t(`teams.roles.${r}`, { defaultValue: r.charAt(0).toUpperCase() + r.slice(1) })}
            </Badge>
          ))}
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={logout} className="gap-2 text-text-muted">
        <LogOut className="size-4" />
        {t("auth.logout")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

// ── Rail + section panel navigation ────────────────────────────────────

const groupFirstHref = (g: NavGroup): string => g.href ?? g.items[0]?.href ?? "/";

// Determines which single nav group "owns" the current URL: the group with an item (or its own
// href) matching the path exactly or as a parent.
const findActiveGroupId = (
  groups: NavGroup[],
  pathname: string | null,
  isNavItemActive: (href: string) => boolean,
): string | undefined =>
  groups.find((g) =>
    g.href
      ? g.href === "/"
        ? pathname === "/"
        : isNavItemActive(g.href)
      : g.items.some((i) => isNavItemActive(i.href)),
  )?.id;

const railWidth = 56;
const panelWidth = 216;

const ActivityRailItem = ({
  g,
  t,
  active,
  problemCount,
  panelCollapsed,
  onToggleCollapse,
}: {
  g: NavGroup;
  t: (key: string) => string;
  active: boolean;
  problemCount: number;
  panelCollapsed: boolean;
  onToggleCollapse: () => void;
}) => {
  const showBadge = g.id === "monitoring" && problemCount > 0;
  const hasPanel = g.items.length > 0;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={groupFirstHref(g)}
          aria-current={active ? "page" : undefined}
          onClick={(e) => {
            if (hasPanel && active) {
              e.preventDefault();
              onToggleCollapse();
            }
          }}
          className={cn(
            "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] transition-colors",
            active
              ? "bg-accent-soft text-accent"
              : "text-text-muted hover:bg-surface-raised hover:text-text",
          )}
        >
          {g.icon}
          {showBadge && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-danger" />}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">
        {hasPanel && active
          ? `${t(g.labelKey)} (${panelCollapsed ? "show" : "hide"})`
          : t(g.labelKey)}
      </TooltipContent>
    </Tooltip>
  );
};

const ActivityRail = ({
  t,
  permissions,
  pathname,
  isNavItemActive,
  problemCount,
  panelCollapsed,
  onToggleCollapse,
}: {
  t: (key: string) => string;
  permissions: string[];
  pathname: string | null;
  isNavItemActive: (href: string) => boolean;
  problemCount: number;
  panelCollapsed: boolean;
  onToggleCollapse: () => void;
}) => {
  const groups = visibleNavGroups(permissions);
  const activeGroupId = findActiveGroupId(groups, pathname, isNavItemActive);
  return (
    <nav
      aria-label="Sections"
      className="ov-scrollbar flex w-14 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-border bg-sidebar py-3"
      style={{ width: railWidth }}
    >
      {groups.map((g) => (
        <ActivityRailItem
          key={g.id}
          g={g}
          t={t}
          active={g.id === activeGroupId}
          problemCount={problemCount}
          panelCollapsed={panelCollapsed}
          onToggleCollapse={onToggleCollapse}
        />
      ))}
    </nav>
  );
};

const SectionPanel = ({
  t,
  permissions,
  pathname,
  isNavItemActive,
  onCollapse,
}: {
  t: (key: string) => string;
  permissions: string[];
  pathname: string | null;
  isNavItemActive: (href: string) => boolean;
  onCollapse: () => void;
}) => {
  const groups = visibleNavGroups(permissions);
  const activeGroupId = findActiveGroupId(groups, pathname, isNavItemActive);
  const activeGroup = groups.find((g) => g.id === activeGroupId && g.items.length > 0);
  if (!activeGroup) {
    return null;
  }
  const selectedHref =
    activeGroup.items.find((i) => isNavItemActive(i.href))?.href ??
    activeGroup.items.find((i) => i.href.split("?")[0] === pathname)?.href;
  return (
    <nav
      aria-label={t(activeGroup.labelKey)}
      className="ov-scrollbar flex shrink-0 flex-col overflow-y-auto border-r border-border bg-sidebar"
      style={{ width: panelWidth }}
    >
      <div className="flex items-center justify-between py-2 pl-4 pr-1.5 pt-2.5">
        <span className="text-xs font-semibold text-text-muted">{t(activeGroup.labelKey)}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Collapse section panel"
              onClick={onCollapse}
              className="cursor-pointer rounded p-1 text-text-faint hover:text-text"
            >
              <ChevronLeft className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Collapse</TooltipContent>
        </Tooltip>
      </div>
      {activeGroup.items.map((item) => {
        const sel = item.href === selectedHref;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2.5 px-4 py-[0.45rem] text-[0.8125rem] transition-colors",
              sel
                ? "bg-accent-soft font-semibold text-text"
                : "font-normal text-text-muted hover:bg-surface-raised",
            )}
          >
            <span
              className={cn("flex [&_svg]:size-[17px]", sel ? "text-accent" : "text-text-faint")}
            >
              {item.icon}
            </span>
            {t(item.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
};

const CollapsedPanelHandle = ({ onExpand }: { onExpand: () => void }) => (
  <div className="flex shrink-0 justify-center border-r border-border bg-sidebar pt-2.5">
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Expand section panel"
          onClick={onExpand}
          className="cursor-pointer rounded p-1 text-text-faint hover:text-text"
        >
          <ChevronRight className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">Expand section panel</TooltipContent>
    </Tooltip>
  </div>
);

const MobileNavGroupRow = ({
  group: g,
  active,
  isOpen,
  onToggle,
  isNavItemActive,
  problemCount,
  onNavigate,
  t,
}: {
  group: NavGroup;
  active: boolean;
  isOpen: boolean;
  onToggle: () => void;
  isNavItemActive: (href: string) => boolean;
  problemCount: number;
  onNavigate: () => void;
  t: (key: string) => string;
}) => {
  const hasItems = g.items.length > 0;
  return (
    <div>
      {hasItems ? (
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left",
            active ? "text-text" : "text-text-muted",
          )}
        >
          <span className={active ? "text-accent" : "text-text-muted"}>{g.icon}</span>
          <span className={cn("flex-1 text-[0.8125rem]", active && "font-semibold")}>
            {t(g.labelKey)}
          </span>
          {g.id === "monitoring" && problemCount > 0 && (
            <span className="size-1.5 rounded-full bg-danger" />
          )}
          <ChevronDown
            className={cn(
              "size-[18px] text-text-faint transition-transform",
              isOpen && "rotate-180",
            )}
          />
        </button>
      ) : (
        <Link
          href={groupFirstHref(g)}
          onClick={onNavigate}
          className={cn(
            "flex w-full items-center gap-3 px-4 py-2.5",
            active ? "text-text" : "text-text-muted",
          )}
        >
          <span className={active ? "text-accent" : "text-text-muted"}>{g.icon}</span>
          <span className={cn("flex-1 text-[0.8125rem]", active && "font-semibold")}>
            {t(g.labelKey)}
          </span>
        </Link>
      )}
      {hasItems && isOpen && (
        <div>
          {g.items.map((item) => {
            const sel = isNavItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center py-2 pl-[3.4rem] pr-4 text-[0.8rem]",
                  sel ? "font-semibold text-text" : "font-normal text-text-muted",
                )}
              >
                {t(item.labelKey)}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

const MobileNavDrawer = ({
  open,
  onClose,
  t,
  permissions,
  pathname,
  isNavItemActive,
  problemCount,
}: {
  open: boolean;
  onClose: () => void;
  t: (key: string) => string;
  permissions: string[];
  pathname: string | null;
  isNavItemActive: (href: string) => boolean;
  problemCount: number;
}) => {
  const groups = visibleNavGroups(permissions);
  const activeGroupId = findActiveGroupId(groups, pathname, isNavItemActive);
  const [openId, setOpenId] = useState<string | null>(() => activeGroupId ?? null);
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="left" className="w-[260px] p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div
          className="flex items-center border-b border-border px-4"
          style={{ height: topBarHeight }}
        >
          {/* biome-ignore lint/performance/noImgElement: static local asset, no next/image benefit here */}
          <img src="/Overwatch_sign.png" alt="" className="size-[22px]" />
          <span className="ml-3 text-xs font-bold uppercase tracking-[0.14em] text-text">
            {t("app.name")}
          </span>
        </div>
        <div className="ov-scrollbar flex-1 overflow-y-auto py-1">
          {groups.map((g) => (
            <MobileNavGroupRow
              key={g.id}
              group={g}
              active={g.id === activeGroupId}
              isOpen={openId === g.id}
              onToggle={() => setOpenId(openId === g.id ? null : g.id)}
              isNavItemActive={isNavItemActive}
              problemCount={problemCount}
              onNavigate={onClose}
              t={t}
            />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
};

// The tooltip wraps the whole menu, and React bubbles pointer events from the open (portaled)
// menu back up to that wrapper — so the tooltip kept thinking the pointer was still over the
// button and never closed. It's controlled here: forced shut while the menu is open.
const AlertSettingsButton = ({
  soundMenuOpen,
  setSoundMenuOpen,
  soundEnabled,
  soundMenuProps,
}: {
  soundMenuOpen: boolean;
  setSoundMenuOpen: (v: boolean) => void;
  soundEnabled: boolean;
  soundMenuProps: Omit<
    React.ComponentProps<typeof AlertSoundMenu>,
    "open" | "onOpenChange" | "anchor"
  >;
}) => {
  const [tipOpen, setTipOpen] = useState(false);
  return (
    <Tooltip open={tipOpen && !soundMenuOpen} onOpenChange={setTipOpen}>
      <TooltipTrigger asChild>
        <span>
          <AlertSoundMenu
            open={soundMenuOpen}
            onOpenChange={(v) => {
              setTipOpen(false);
              setSoundMenuOpen(v);
            }}
            anchor={
              <button
                type="button"
                aria-label="Alert settings"
                className={cn(
                  "cursor-pointer rounded p-1.5",
                  soundEnabled ? "text-text-muted hover:text-text" : "text-text-faint",
                )}
              >
                <SlidersHorizontal className="size-[17px]" />
              </button>
            }
            {...soundMenuProps}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>Alert settings</TooltipContent>
    </Tooltip>
  );
};

const TopBar = ({
  t,
  onOpenPalette,
  onOpenMobileNav,
  problemCount,
  health,
  unreadCenterCount,
  openNotifCenter,
  soundMenuOpen,
  setSoundMenuOpen,
  soundEnabled,
  toggleMode,
  isDark,
  user,
  initials,
  logout,
  soundMenuProps,
}: {
  t: (key: string, opts?: { defaultValue: string }) => string;
  onOpenPalette: () => void;
  onOpenMobileNav: () => void;
  problemCount: number;
  health: { ok: boolean; zabbix: boolean } | null;
  unreadCenterCount: number;
  openNotifCenter: () => void;
  soundMenuOpen: boolean;
  setSoundMenuOpen: (v: boolean) => void;
  soundEnabled: boolean;
  toggleMode: () => void;
  isDark: boolean;
  user: { display_name?: string; username: string; roles?: string[] } | null;
  initials: string;
  logout: () => void;
  soundMenuProps: Omit<
    React.ComponentProps<typeof AlertSoundMenu>,
    "open" | "onOpenChange" | "anchor"
  >;
}) => (
  <header
    className="sticky top-0 z-40 shrink-0 border-b border-border bg-panel"
    style={{ height: topBarHeight }}
  >
    <div
      className="flex items-center gap-2 overflow-hidden px-2 sm:px-5"
      style={{ height: topBarHeight }}
    >
      <button
        type="button"
        aria-label="Open navigation menu"
        onClick={onOpenMobileNav}
        className="shrink-0 cursor-pointer rounded p-1.5 text-text-muted md:hidden"
      >
        <MenuIcon className="size-[18px]" />
      </button>

      <Link href="/" className="mr-2 flex shrink-0 items-center gap-2 md:mr-6">
        {/* biome-ignore lint/performance/noImgElement: static local asset, no next/image benefit here */}
        <img src="/Overwatch_sign.png" alt="" className="size-6 object-contain" />
        <span className="hidden text-[0.8125rem] font-bold uppercase tracking-[0.14em] text-text sm:block">
          {t("app.name")}
        </span>
      </Link>

      <button
        type="button"
        onClick={onOpenPalette}
        aria-label="Search pages"
        className="flex h-[30px] flex-1 cursor-pointer items-center gap-2 border border-border bg-surface-raised/60 px-2 text-text-faint transition-colors hover:border-border-strong hover:text-text-muted sm:max-w-[440px] sm:flex-none sm:flex-1"
      >
        <Search className="size-[15px]" />
        <span className="hidden flex-1 whitespace-nowrap text-left text-xs sm:inline">
          {t("nav.goTo", { defaultValue: "Search or jump to…" })}
        </span>
        <span className="hidden font-mono text-[0.6563rem] sm:block">⌘K</span>
      </button>

      <div className="hidden flex-1 sm:block" />

      <Link
        href="/problems"
        className={cn(
          "flex h-6 shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border px-2 text-xs font-medium",
          problemCount > 0
            ? "border-danger/40 bg-danger-soft text-danger"
            : "border-border text-text-muted",
        )}
      >
        {problemCount > 0 ? (
          <TriangleAlert className="size-[14px]" />
        ) : (
          <CheckCircle2 className="size-[14px]" />
        )}
        <span className="hidden sm:inline">
          {problemCount > 0
            ? `${problemCount} problem${problemCount !== 1 ? "s" : ""}`
            : t("metrics.noProblems")}
        </span>
      </Link>

      <HealthIndicator health={health} t={t} />

      <Separator orientation="vertical" className="mx-1 hidden h-6 sm:block" />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("nav.notificationCenter")}
            onClick={openNotifCenter}
            className="relative cursor-pointer rounded p-1.5 text-text-muted hover:text-text"
          >
            <Inbox className="size-[18px]" />
            {unreadCenterCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex min-w-[13px] items-center justify-center rounded-full bg-danger px-[3px] text-[0.5rem] font-semibold leading-[13px] text-white">
                {unreadCenterCount}
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("nav.notificationCenter")}</TooltipContent>
      </Tooltip>

      <AlertSettingsButton
        soundMenuOpen={soundMenuOpen}
        setSoundMenuOpen={setSoundMenuOpen}
        soundEnabled={soundEnabled}
        soundMenuProps={soundMenuProps}
      />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("theme.toggle")}
            onClick={toggleMode}
            className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text"
          >
            {isDark ? <Sun className="size-[17px]" /> : <Moon className="size-[17px]" />}
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("theme.toggle")}</TooltipContent>
      </Tooltip>

      {user && <UserMenu user={user} initials={initials} logout={logout} t={t} />}
    </div>
  </header>
);

// ── Notification toast stack ──────────────────────────────────────────

const NotificationStack = ({
  notifications,
  setNotifications,
  dismissNotif,
  snoozeProblem,
}: {
  notifications: Problem[];
  setNotifications: (v: Problem[]) => void;
  dismissNotif: (eventid: string) => void;
  snoozeProblem: (eventid: string, minutes: number) => void;
}) =>
  notifications.length > 0 && (
    <div className="pointer-events-none fixed bottom-4 right-2 z-[2000] flex max-h-[80vh] flex-col-reverse gap-2 overflow-y-auto sm:bottom-6 sm:right-6 [&>*]:pointer-events-auto [&>*]:max-w-[calc(100vw-16px)]">
      {notifications.length > 3 && (
        <button
          type="button"
          onClick={() => setNotifications([])}
          className="flex cursor-pointer justify-end pr-1 text-[0.72rem] text-text-muted hover:text-text"
        >
          Dismiss all ({notifications.length})
        </button>
      )}
      {notifications.map((p) => (
        <NotifCard
          key={p.eventid}
          problem={p}
          onDismiss={() => dismissNotif(p.eventid)}
          onSnooze={(minutes) => {
            snoozeProblem(p.eventid, minutes);
            dismissNotif(p.eventid);
          }}
        />
      ))}
    </div>
  );

// ── Shell ─────────────────────────────────────────────────────────────

const AppShellInner = ({ children }: PropsWithChildren) => {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { user, logout } = useAuth();

  // Tabbed sections are path-based (/reports/availability), so a nav item is active when the page
  // is its exact path or anywhere beneath it (/alerts/actions covers /alerts/actions/scripts).
  const isNavItemActive = useCallback(
    (href: string): boolean => pathname === href || !!pathname?.startsWith(`${href}/`),
    [pathname],
  );

  const navGroupsVisible = visibleNavGroups(user?.permissions ?? []);
  const activeGroupId = findActiveGroupId(navGroupsVisible, pathname, isNavItemActive);
  const hasSectionPanel =
    (navGroupsVisible.find((g) => g.id === activeGroupId)?.items.length ?? 0) > 0;
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const prevActiveGroupId = useRef(activeGroupId);
  useEffect(() => {
    if (prevActiveGroupId.current !== activeGroupId) {
      prevActiveGroupId.current = activeGroupId;
      setPanelCollapsed(false);
    }
  }, [activeGroupId]);

  const { mode, toggle: toggleMode } = useThemeMode();
  const isDark = mode === "dark";
  const [notifCenterOpen, setNotifCenterOpen] = useState(false);
  const [storedHistory, setStoredHistory] = useState<StoredNotif[]>([]);
  const [centerLoading, setCenterLoading] = useState(false);
  const [lastReadClock, setLastReadClock] = useState(() => {
    if (typeof window === "undefined") {
      return 0;
    }
    return Number.parseInt(localStorage.getItem("notifLastReadClock") ?? "0");
  });
  const [clearedBefore, setClearedBefore] = useState(() => {
    if (typeof window === "undefined") {
      return 0;
    }
    return Number.parseInt(localStorage.getItem("notifClearedBefore") ?? "0");
  });

  useEffect(() => {
    api
      .getNotifHistory()
      .then((r) => setStoredHistory(r.history))
      .catch(() => {});
  }, []);

  const unreadCenterCount = storedHistory.filter(
    (n) => n.clock > lastReadClock && n.clock > clearedBefore,
  ).length;

  const saveToHistory = useCallback((entries: StoredNotif[]) => {
    setStoredHistory((current) => {
      const existingIds = new Set(current.map((n) => n.id));
      const fresh = entries.filter((e) => !existingIds.has(e.id));
      if (fresh.length === 0) {
        return current;
      }
      const merged = [...fresh, ...current].slice(0, 2000);
      void api.saveNotifHistory(fresh);
      return merged;
    });
  }, []);

  const {
    soundEnabled,
    soundPreset,
    desktopNotifEnabled,
    desktopNotifPersistentEnabled,
    customSounds,
    customFileInputRef,
    previewingKey,
    showDesktopNotification,
    toggleDesktopNotif,
    toggleDesktopNotifPersistent,
    toggleSound,
    selectSoundPreset,
    handlePreview,
    handleDeleteCustomSound,
    handleCustomFileChange,
    soundRef,
    soundPresetRef,
  } = useSoundSettings();
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [notifSettingsOpen, setNotifSettingsOpen] = useState(false);

  const {
    settings: notificationSettings,
    updateSettings,
    addRule,
    updateRule,
    removeRule,
  } = useNotificationSettings();
  // Same ref-mirroring pattern as soundRef/soundPresetRef — the poller reads
  // this every tick without needing its interval torn down when the global
  // default toggles.
  const defaultPersistentRef = useRef(desktopNotifPersistentEnabled);
  defaultPersistentRef.current = desktopNotifPersistentEnabled;

  const {
    health,
    activeProblems,
    setActiveProblems,
    notifications,
    setNotifications,
    dismissNotif,
    snoozeProblem,
  } = useAlertPolling({
    saveToHistory,
    showDesktopNotification,
    soundRef,
    soundPresetRef,
    notificationSettings,
    defaultPersistentRef,
  });

  const openNotifCenter = () => {
    setNotifCenterOpen(true);
    setCenterLoading(true);
    const now = Math.floor(Date.now() / 1000);
    setLastReadClock(now);
    localStorage.setItem("notifLastReadClock", String(now));
    Promise.all([api.getAlertEvents(500), api.getProblems()])
      .then(([_evRes, prRes]) => {
        setActiveProblems(prRes.problems);
      })
      .catch(() => {})
      .finally(() => setCenterLoading(false));
  };

  const markAllRead = () => {
    const now = Math.floor(Date.now() / 1000);
    setLastReadClock(now);
    localStorage.setItem("notifLastReadClock", String(now));
  };

  const clearHistory = () => {
    const now = Math.floor(Date.now() / 1000);
    setClearedBefore(now);
    localStorage.setItem("notifClearedBefore", String(now));
  };

  const refreshCenter = () => {
    setCenterLoading(true);
    Promise.all([api.getNotifHistory(), api.getProblems()])
      .then(([hr, prRes]) => {
        setStoredHistory(hr.history);
        setActiveProblems(prRes.problems);
      })
      .catch(() => {})
      .finally(() => setCenterLoading(false));
  };

  const acknowledgeInHistory = (id: string) => {
    setStoredHistory((prev) => {
      const updated = prev.map((n) => (n.id === id ? { ...n, acknowledged: true } : n));
      const entry = updated.find((n) => n.id === id);
      if (entry) {
        void api.saveNotifHistory([entry]);
      }
      return updated;
    });
  };

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const initials = (user?.display_name || user?.username)?.slice(0, 2).toUpperCase() ?? "??";
  const problemCount = activeProblems.filter((p) => !p.acknowledged).length;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen flex-col bg-app text-text">
        <TopBar
          t={t}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          problemCount={problemCount}
          health={health}
          unreadCenterCount={unreadCenterCount}
          openNotifCenter={openNotifCenter}
          soundMenuOpen={soundMenuOpen}
          setSoundMenuOpen={setSoundMenuOpen}
          soundEnabled={soundEnabled && notificationSettings.enabled}
          toggleMode={toggleMode}
          isDark={isDark}
          user={user}
          initials={initials}
          logout={logout}
          soundMenuProps={{
            notificationsEnabled: notificationSettings.enabled,
            toggleNotifications: () => {
              const next = !notificationSettings.enabled;
              updateSettings({ enabled: next });
              if (!next) {
                // Popups already on screen would otherwise sit there after "turning it all off".
                setNotifications([]);
              }
            },
            soundEnabled,
            toggleSound,
            desktopNotifEnabled,
            toggleDesktopNotif,
            desktopNotifPersistentEnabled,
            toggleDesktopNotifPersistent,
            soundPreset,
            selectSoundPreset,
            customSounds,
            previewingKey,
            handlePreview,
            handleDeleteCustomSound,
            customFileInputRef,
            onOpenNotificationSettings: () => {
              setSoundMenuOpen(false);
              setNotifSettingsOpen(true);
            },
          }}
        />

        <div className="flex min-h-0 flex-1">
          <div className="hidden md:flex">
            <ActivityRail
              t={t}
              permissions={user?.permissions ?? []}
              pathname={pathname}
              isNavItemActive={isNavItemActive}
              problemCount={problemCount}
              panelCollapsed={panelCollapsed}
              onToggleCollapse={() => setPanelCollapsed((v) => !v)}
            />
            {hasSectionPanel && panelCollapsed && (
              <CollapsedPanelHandle onExpand={() => setPanelCollapsed(false)} />
            )}
            {!panelCollapsed && (
              <SectionPanel
                t={t}
                permissions={user?.permissions ?? []}
                pathname={pathname}
                isNavItemActive={isNavItemActive}
                onCollapse={() => setPanelCollapsed(true)}
              />
            )}
          </div>

          <main className="min-w-0 flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-5">
            {/* Keyed on the page only, so a crashed page recovers on navigation
                while the top bar and menu stay mounted. */}
            <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
          </main>
        </div>

        <MobileNavDrawer
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          t={t}
          permissions={user?.permissions ?? []}
          pathname={pathname}
          isNavItemActive={isNavItemActive}
          problemCount={problemCount}
        />

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          permissions={user?.permissions ?? []}
        />

        <NotificationSettingsDialog
          open={notifSettingsOpen}
          onClose={() => setNotifSettingsOpen(false)}
          settings={notificationSettings}
          updateSettings={updateSettings}
          addRule={addRule}
          updateRule={updateRule}
          removeRule={removeRule}
        />

        <NotificationStack
          notifications={notifications}
          setNotifications={setNotifications}
          dismissNotif={dismissNotif}
          snoozeProblem={snoozeProblem}
        />

        <NotificationCenter
          open={notifCenterOpen}
          onClose={() => setNotifCenterOpen(false)}
          history={storedHistory}
          problems={activeProblems}
          lastReadClock={lastReadClock}
          clearedBefore={clearedBefore}
          onMarkAllRead={markAllRead}
          onClearHistory={clearHistory}
          onRefresh={refreshCenter}
          onOpenSettings={() => setNotifSettingsOpen(true)}
          onAcknowledge={async (id) => {
            await api.acknowledgeProblem(id, {
              problem_name: "",
              hostname: "",
              severity: 0,
              note: "",
            });
            acknowledgeInHistory(id);
            api
              .getProblems()
              .then((r) => setActiveProblems(r.problems))
              .catch(() => {});
          }}
          loading={centerLoading}
        />

        <input
          ref={customFileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleCustomFileChange}
        />
      </div>
    </TooltipProvider>
  );
};

export const AppShell = ({ children }: PropsWithChildren) => (
  <Suspense fallback={<div className="min-h-screen bg-app" />}>
    <AppShellInner>{children}</AppShellInner>
  </Suspense>
);
