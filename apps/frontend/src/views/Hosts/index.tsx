"use client";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Download,
  Layers,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Router,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type ColumnFilterConfig, DataTable } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatTicker } from "@/components/ui/stat-ticker";
import { Toast, type ToastState } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type Host, type HostInterface, type HostTag } from "../../app/api";
import { hostsApi } from "../../app/api/hosts";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { useSync } from "../../app/context/SyncContext";
import { useFavorites } from "../../lib/favorites";
import { AddHostWizard } from "./AddHostWizard";
import { BulkImportAccordion } from "./BulkImportAccordion";
import { EditHostDialog } from "./EditHostDialog";
import { HostDetailDrawer } from "./HostDetailDrawer";
import { AVAIL_CONFIG, AvailabilityCell, ProblemsCell } from "./shared";
import { TagEditorDialog } from "./TagEditorDialog";

type HostRow = Host & { id: string };

type HostEditForm = {
  name: string;
  ip: string;
  proxyid: string;
  status: string;
  group_ids: string[];
};

type HostUpdatePayload = {
  name?: string;
  ip?: string;
  proxyid?: string;
  status?: number;
  group_ids?: string[];
};

const buildHostUpdatePayload = (editForm: HostEditForm, editHost: Host): HostUpdatePayload => {
  const payload: HostUpdatePayload = {};
  if (editForm.name !== (editHost.name ?? editHost.host)) {
    payload.name = editForm.name;
  }
  const origIp = editHost.interfaces?.find((i) => i.type === "1")?.ip ?? "";
  if (editForm.ip !== origIp) {
    payload.ip = editForm.ip;
  }
  if (editForm.proxyid !== (editHost.proxyid ?? "")) {
    payload.proxyid = editForm.proxyid;
  }
  if (editForm.status !== editHost.status) {
    payload.status = Number(editForm.status);
  }
  const origGroupIds = (editHost.groups ?? [])
    .map((g) => g.groupid)
    .sort()
    .join(",");
  const newGroupIds = [...editForm.group_ids].sort().join(",");
  if (origGroupIds !== newGroupIds) {
    payload.group_ids = editForm.group_ids;
  }
  return payload;
};

const HostTagsCell = ({
  tags,
  rowHost,
  deleteTagInline,
}: {
  tags: HostTag[];
  rowHost: Host;
  deleteTagInline: (host: Host, tag: HostTag) => void;
}) => {
  if (tags.length === 0) {
    return <span className="text-xs text-text-muted">—</span>;
  }
  return (
    <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
      {tags.slice(0, 3).map((t) => (
        <Badge key={`${t.tag}:${t.value}`} variant="neutral" className="shrink-0 gap-1 normal-case">
          {t.value ? `${t.tag}: ${t.value}` : t.tag}
          {t.tag !== "team" && (
            <button
              type="button"
              aria-label={`Remove tag ${t.tag}`}
              onClick={(e) => {
                e.stopPropagation();
                deleteTagInline(rowHost, t);
              }}
              className="cursor-pointer text-text-faint hover:text-danger"
            >
              ×
            </button>
          )}
        </Badge>
      ))}
      {tags.length > 3 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="self-center text-xs text-text-muted">+{tags.length - 3}</span>
          </TooltipTrigger>
          <TooltipContent>
            {tags
              .slice(3)
              .map((t) => `${t.tag}: ${t.value}`)
              .join(", ")}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
};

// Row actions consolidate into a single kebab, dimmed until the row is
// hovered or the menu is open — keeps the ledger quiet at rest.
const HostRowActionsMenu = ({
  onEdit,
  onEditTags,
  onManageTemplates,
  onDelete,
}: {
  onEdit: () => void;
  onEditTags: () => void;
  onManageTemplates: () => void;
  onDelete: () => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Row actions"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "cursor-pointer rounded p-1 text-text-faint transition-opacity hover:text-text group-hover/row:opacity-100",
            open ? "opacity-100" : "opacity-0",
          )}
        >
          <MoreVertical className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={onEdit} className="gap-2">
          <Pencil className="size-4" />
          Edit host
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEditTags} className="gap-2">
          <Tag className="size-4" />
          Edit tags
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onManageTemplates} className="gap-2">
          <Layers className="size-4" />
          Manage templates
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete} className="gap-2 text-danger">
          <Trash2 className="size-4" />
          Delete host
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

// Filter value for "no proxy": the proxy column holds "" for those hosts, which can't be a pick-list value.
const DIRECT_PROXY = "__direct__";

export const Hosts = () => {
  const { t } = useTranslation();
  const { lastSync } = useSync();
  const tick = useRefreshTick();

  const [hostname, setHostname] = useState("");
  const [ip, setIp] = useState("");
  const [template, setTemplate] = useState("Linux by Zabbix agent");
  const [templates, setTemplates] = useState<Array<{ templateid: string; name: string }>>([]);
  const [proxyid, setProxyid] = useState("");
  const [proxies, setProxies] = useState<Array<{ proxyid: string; name: string }>>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [hostGroups, setHostGroups] = useState<Array<{ groupid: string; name: string }>>([]);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [applyTeamTag, setApplyTeamTag] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [bulkApplyTeamTag, setBulkApplyTeamTag] = useState(true);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Host | null>(null);
  const [editHost, setEditHost] = useState<Host | null>(null);
  const [editForm, setEditForm] = useState<HostEditForm>({
    name: "",
    ip: "",
    proxyid: "",
    status: "0",
    group_ids: [],
  });
  const [editSaving, setEditSaving] = useState(false);
  const [tagHost, setTagHost] = useState<Host | null>(null);
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });

  const [selectedHost, setSelectedHost] = useState<Host | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  type DrawerItem = {
    itemid: string;
    name: string;
    key_: string;
    lastvalue: string;
    lastclock: number | null;
  };
  type DrawerTrigger = {
    triggerid: string;
    description: string;
    priority: number;
    value: number;
    lastchange: number;
    status: number;
  };
  const [drawerItems, setDrawerItems] = useState<DrawerItem[]>([]);
  const [drawerTriggers, setDrawerTriggers] = useState<DrawerTrigger[]>([]);
  const [drawerTemplates, setDrawerTemplates] = useState<
    Array<{ templateid: string; name: string }>
  >([]);
  const { isFav: isFavItem } = useFavorites("favorite_items");
  const { isFav: isFavTrigger } = useFavorites("favorite_triggers");

  const openDrawer = useCallback(async (host: Host) => {
    setSelectedHost(host);
    setDrawerItems([]);
    setDrawerTriggers([]);
    setDrawerTemplates([]);
    setDrawerLoading(true);
    try {
      const [itemsRes, triggersRes, templatesRes] = await Promise.all([
        api.listAllItems({ hostname: host.host }),
        api.listAllTriggers({ hostname: host.host }),
        hostsApi.getHostTemplates(host.host),
      ]);
      setDrawerItems(itemsRes.items);
      setDrawerTriggers(triggersRes.triggers);
      setDrawerTemplates(templatesRes.templates);
    } catch {
      /* non-critical — drawer shows empty state */
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  const closeDrawer = useCallback(() => setSelectedHost(null), []);

  // `/hosts?host=NAME` (e.g. from a Host metrics tile) opens that host's drawer once the list loads.
  const linkedHost = useSearchParams().get("host");
  const openedLinkedHost = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedHost || openedLinkedHost.current === linkedHost) {
      return;
    }
    const match = hosts.find((h) => h.host === linkedHost);
    if (match) {
      openedLinkedHost.current = linkedHost;
      void openDrawer(match);
    }
  }, [linkedHost, hosts, openDrawer]);

  const showToast = useCallback((message: string, severity: "success" | "error") => {
    setToast({ open: true, message, severity });
  }, []);

  const reload = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const res = await api.listHosts();
        setHosts(res.hosts);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const onToggleHostStatus = useCallback(
    async (h: Host) => {
      const newStatus = h.status === "0" ? "1" : "0";
      try {
        await api.updateHost(h.host, { status: Number(newStatus) });
        showToast(`Host ${newStatus === "0" ? "enabled" : "disabled"}.`, "success");
        setSelectedHost((cur) =>
          cur && cur.host === h.host ? { ...cur, status: newStatus } : cur,
        );
        await reload();
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      }
    },
    [reload, showToast],
  );

  useEffect(() => {
    void reload(lastSync > 0);
  }, [reload, lastSync]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void reload(true);
    }
  }, [tick]);

  useEffect(() => {
    api
      .listTemplates()
      .then((r) => setTemplates(r.templates))
      .catch(() => {});
    api
      .listProxies()
      .then((r) => setProxies(r.proxies))
      .catch(() => {});
    api
      .listHostGroups({ mine: true })
      .then((r) => setHostGroups(r.groups))
      .catch(() => {});
  }, []);

  const onCreate = async () => {
    setCreating(true);
    try {
      await api.createHost({
        hostname,
        ip,
        template,
        proxyid: proxyid || undefined,
        group_ids: groupIds.length > 0 ? groupIds : undefined,
        apply_team_tag: applyTeamTag,
      });
      showToast("Host added successfully.", "success");
      setHostname("");
      setIp("");
      setProxyid("");
      setGroupIds([]);
      setAddOpen(false);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setCreating(false);
    }
  };

  const onDelete = useCallback(
    async (h: Host) => {
      try {
        await api.deleteHost(h.host);
        showToast(`Host '${h.host}' deleted.`, "success");
        setConfirmDelete(null);
        await reload();
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      }
    },
    [reload, showToast],
  );

  const openEditHost = useCallback((h: Host) => {
    const hIp = h.interfaces?.find((i) => i.type === "1")?.ip ?? "";
    setEditForm({
      name: h.name ?? h.host,
      ip: hIp,
      proxyid: h.proxyid ?? "",
      status: h.status ?? "0",
      group_ids: (h.groups ?? []).map((g) => g.groupid),
    });
    setEditHost(h);
  }, []);

  const onEditSave = async () => {
    if (!editHost) {
      return;
    }
    setEditSaving(true);
    try {
      const payload = buildHostUpdatePayload(editForm, editHost);
      await api.updateHost(editHost.host, payload);
      showToast("Host updated.", "success");
      setEditHost(null);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setEditSaving(false);
    }
  };

  const openTagEditor = useCallback((h: Host) => setTagHost(h), []);

  const [tplHost, setTplHost] = useState<Host | null>(null);
  const [hostTemplates, setHostTemplates] = useState<Array<{ templateid: string; name: string }>>(
    [],
  );
  const [tplLoading, setTplLoading] = useState(false);
  const [tplLinkId, setTplLinkId] = useState("");
  const [tplLinking, setTplLinking] = useState(false);

  const openTplDialog = useCallback(async (h: Host) => {
    setTplHost(h);
    setTplLinkId("");
    setTplLoading(true);
    try {
      const r = await hostsApi.getHostTemplates(h.host);
      setHostTemplates(r.templates);
    } catch {
      setHostTemplates([]);
    } finally {
      setTplLoading(false);
    }
  }, []);

  const onLinkTemplate = async () => {
    if (!(tplHost && tplLinkId)) {
      return;
    }
    setTplLinking(true);
    try {
      await hostsApi.linkTemplate(tplHost.host, tplLinkId);
      showToast("Template linked.", "success");
      const r = await hostsApi.getHostTemplates(tplHost.host);
      setHostTemplates(r.templates);
      setTplLinkId("");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setTplLinking(false);
    }
  };

  const onUnlinkTemplate = async (templateid: string) => {
    if (!tplHost) {
      return;
    }
    try {
      await hostsApi.unlinkTemplate(tplHost.host, templateid);
      showToast("Template unlinked.", "success");
      setHostTemplates((prev) => prev.filter((tpl) => tpl.templateid !== templateid));
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const onSaveTags = async (tags: HostTag[]) => {
    if (!tagHost) {
      return;
    }
    try {
      await api.updateHostTags(tagHost.host, tags);
      showToast("Tags updated.", "success");
      setTagHost(null);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const deleteTagInline = useCallback(
    async (host: Host, tagToRemove: HostTag) => {
      const remaining = (host.tags ?? []).filter(
        (tg) =>
          tg.tag !== "team" && !(tg.tag === tagToRemove.tag && tg.value === tagToRemove.value),
      );
      const teamTag = (host.tags ?? []).filter((tg) => tg.tag === "team");
      setHosts((prev) =>
        prev.map((h) => (h.host === host.host ? { ...h, tags: [...teamTag, ...remaining] } : h)),
      );
      try {
        await api.updateHostTags(host.host, remaining);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
        await reload();
      }
    },
    [showToast, reload],
  );

  const onBulkUpload = async () => {
    if (!uploadFile) {
      return;
    }
    setUploading(true);
    try {
      const res = await api.bulkCreateHosts(uploadFile, bulkApplyTeamTag);
      if (res.failed_count > 0) {
        const failLines = (res.failed as { hostname?: string; reason?: string }[])
          .map((f) =>
            f.hostname ? `• ${f.hostname}: ${f.reason ?? "failed"}` : `• ${f.reason ?? "failed"}`,
          )
          .join("\n");
        const summary =
          res.created_count > 0
            ? `${res.created_count} created, ${res.failed_count} failed:\n${failLines}`
            : `All ${res.failed_count} hosts failed:\n${failLines}`;
        showToast(summary, "error");
      } else {
        showToast(`Bulk import: ${res.created_count} hosts created.`, "success");
      }
      setUploadFile(null);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setUploading(false);
    }
  };

  const pickUploadFile = (file: File | null) => {
    if (!file) {
      return;
    }
    const name = file.name.toLowerCase();
    if (!(name.endsWith(".csv") || name.endsWith(".xlsx"))) {
      showToast("Only .csv and .xlsx files are supported.", "error");
      return;
    }
    setUploadFile(file);
  };

  const filteredHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hosts.filter((h) => {
      if (groupFilter && !(h.groups ?? []).some((g) => g.groupid === groupFilter)) {
        return false;
      }
      if (!q) {
        return true;
      }
      if (h.host.toLowerCase().includes(q)) {
        return true;
      }
      if ((h.name ?? "").toLowerCase().includes(q)) {
        return true;
      }
      return (h.interfaces ?? []).some((i) => i.ip.toLowerCase().includes(q));
    });
  }, [hosts, search, groupFilter]);

  const totalProblems = hosts.reduce((sum, h) => sum + (h.problem_count ?? 0), 0);

  const rows = useMemo<HostRow[]>(
    () => filteredHosts.map((h) => ({ id: h.hostid, ...h })),
    [filteredHosts],
  );

  const columns = useMemo<ColumnDef<HostRow, unknown>[]>(
    () => [
      {
        id: "actions",
        header: "",
        size: 36,
        enableSorting: false,
        cell: ({ row }) => (
          <HostRowActionsMenu
            onEdit={() => openEditHost(row.original)}
            onEditTags={() => openTagEditor(row.original)}
            onManageTemplates={() => void openTplDialog(row.original)}
            onDelete={() => setConfirmDelete(row.original)}
          />
        ),
      },
      {
        accessorKey: "host",
        header: "Name",
        filterFn: "includesString",
        cell: ({ getValue }) => (
          <div className="flex items-center gap-2">
            <Router className="size-4 shrink-0 text-text-muted" />
            <span className="text-sm font-bold text-text">{getValue<string>()}</span>
          </div>
        ),
      },
      {
        id: "ip",
        header: "IP Address",
        filterFn: "includesString",
        accessorFn: (row) => {
          const iface = row.interfaces?.find((i) => i.type === "1") ?? row.interfaces?.[0];
          return iface?.ip ?? "";
        },
        cell: ({ row }) => {
          const ifaces = row.original.interfaces as HostInterface[] | undefined;
          const iface = ifaces?.find((i) => i.type === "1") ?? ifaces?.[0];
          if (!iface) {
            return <span className="text-xs text-text-muted">—</span>;
          }
          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="font-mono text-[0.8rem] text-text">
                  {iface.ip}
                  <span className="opacity-60">:{iface.port}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {iface.ip}:{iface.port}
              </TooltipContent>
            </Tooltip>
          );
        },
      },
      {
        id: "proxy",
        header: "Proxy",
        // "" means no proxy (shown as "Direct"), which a pick list can't carry as a value.
        filterFn: (row, id, value: string) =>
          value === DIRECT_PROXY ? !row.getValue<string>(id) : row.getValue<string>(id) === value,
        accessorFn: (row) => {
          const pid = row.proxyid;
          if (!pid || pid === "0") return "";
          return proxies.find((p) => p.proxyid === pid)?.name ?? pid;
        },
        cell: ({ getValue }) => {
          const name = getValue<string>();
          return name ? (
            <Badge variant="neutral">{name}</Badge>
          ) : (
            <span className="text-xs text-text-muted">Direct</span>
          );
        },
      },
      {
        id: "availability",
        header: "Availability",
        filterFn: "equalsString",
        accessorFn: (row) => {
          const ifaces = row.interfaces;
          const iface = ifaces?.find((i) => i.type === "1") ?? ifaces?.[0];
          return AVAIL_CONFIG[iface?.available ?? "0"]?.label ?? "Unknown";
        },
        cell: ({ row }) => <AvailabilityCell interfaces={row.original.interfaces} />,
      },
      {
        accessorKey: "status",
        header: "Status",
        filterFn: "equalsString",
        cell: ({ getValue }) => {
          const on = getValue<string>() === "0";
          return (
            <div className="flex items-center gap-1.5">
              <span
                className={cn("size-[7px] rounded-full", on ? "bg-success" : "bg-text-faint")}
              />
              <span className="text-xs text-text">{on ? "Enabled" : "Disabled"}</span>
            </div>
          );
        },
      },
      {
        id: "tags",
        header: "Tags",
        filterFn: "includesString",
        accessorFn: (row) =>
          (row.tags ?? []).map((tg) => (tg.value ? `${tg.tag}:${tg.value}` : tg.tag)).join(", "),
        cell: ({ row }) => (
          <HostTagsCell
            tags={row.original.tags ?? []}
            rowHost={row.original}
            deleteTagInline={(host, tg) => void deleteTagInline(host, tg)}
          />
        ),
      },
      {
        accessorKey: "problem_count",
        header: "Problems",
        cell: ({ getValue }) => <ProblemsCell count={getValue<number>()} />,
      },
    ],
    [deleteTagInline, proxies, openEditHost, openTagEditor, openTplDialog],
  );

  // Header filter controls, keyed by column id. The matching rules are the columns' `filterFn`s.
  const columnFilters = useMemo<Record<string, ColumnFilterConfig>>(
    () => ({
      host: { type: "text" },
      ip: { type: "text" },
      proxy: {
        type: "select",
        options: [
          { value: DIRECT_PROXY, label: "Direct (no proxy)" },
          ...proxies.map((p) => ({ value: p.name, label: p.name })),
        ],
      },
      availability: {
        type: "select",
        // Listed explicitly: object keys "0","1","2" iterate in that order, which would put
        // "Unknown" first.
        options: ["1", "2", "0"].map((k) => ({
          value: AVAIL_CONFIG[k]?.label ?? k,
          label: AVAIL_CONFIG[k]?.label ?? k,
        })),
      },
      status: {
        type: "select",
        options: [
          { value: "0", label: "Enabled" },
          { value: "1", label: "Disabled" },
        ],
      },
      tags: { type: "text", placeholder: "Filter tags (e.g. env:prod)…" },
    }),
    [proxies],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-text">{t("hosts.title")}</p>
          <p className="mt-0.5 text-sm text-text-muted">
            Manage hosts, interfaces, and monitor availability
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" className="normal-case" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" />
            Add host
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="shrink-0 normal-case">
                <Download className="size-4" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="gap-2"
                onClick={() => {
                  window.location.href = "/api/hosts/download?format=xlsx";
                }}
              >
                <Download className="size-4 text-text-muted" />
                Excel (.xlsx)
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2"
                onClick={() => {
                  window.location.href = "/api/hosts/download?format=csv";
                }}
              >
                <Download className="size-4 text-text-muted" />
                CSV (.csv)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Stats ticker */}
      <StatTicker
        stats={[
          { label: "Total hosts", value: loading ? "–" : hosts.length },
          {
            label: "Available",
            value: loading
              ? "–"
              : hosts.filter((h) => h.interfaces?.some((i) => i.available === "1")).length,
          },
          {
            label: "Unavailable",
            value: loading
              ? "–"
              : hosts.filter((h) => h.interfaces?.some((i) => i.available === "2")).length,
            tone: "text-danger",
          },
          {
            label: "Active problems",
            value: loading ? "–" : totalProblems,
            tone: !loading && totalProblems > 0 ? "text-warning" : undefined,
          },
        ]}
      />

      {/* Inventory table */}
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <p className="whitespace-nowrap text-sm font-bold text-text">Host inventory</p>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
            <Input
              placeholder="Search by name or IP…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select
            value={groupFilter || "__all__"}
            onValueChange={(v) => setGroupFilter(v === "__all__" ? "" : v)}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Host group" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All groups</SelectItem>
              {hostGroups.map((g) => (
                <SelectItem key={g.groupid} value={g.groupid}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Refresh"
                onClick={() => void reload()}
                className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text"
              >
                <RefreshCw className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        </div>
        {loading && <div className="h-0.5 w-full animate-pulse bg-accent" />}
        <DataTable
          columns={columns}
          data={rows}
          filters={columnFilters}
          getRowId={(r) => r.id}
          onRowClick={(row) => void openDrawer(row)}
        />
      </div>

      {/* Management accordions */}
      <AddHostWizard
        open={addOpen}
        onOpenChange={setAddOpen}
        hostname={hostname}
        setHostname={setHostname}
        ip={ip}
        setIp={setIp}
        template={template}
        setTemplate={setTemplate}
        templates={templates}
        proxyid={proxyid}
        setProxyid={setProxyid}
        proxies={proxies}
        groupIds={groupIds}
        setGroupIds={setGroupIds}
        hostGroups={hostGroups}
        applyTeamTag={applyTeamTag}
        setApplyTeamTag={setApplyTeamTag}
        existingNames={hosts.map((h) => h.host)}
        submitting={creating}
        onCreate={() => void onCreate()}
      />

      <BulkImportAccordion
        uploadFile={uploadFile}
        uploading={uploading}
        dragActive={dragActive}
        setDragActive={setDragActive}
        pickUploadFile={pickUploadFile}
        applyTeamTag={bulkApplyTeamTag}
        setApplyTeamTag={setBulkApplyTeamTag}
        onBulkUpload={() => void onBulkUpload()}
      />

      <TagEditorDialog tagHost={tagHost} onClose={() => setTagHost(null)} onSave={onSaveTags} />

      <EditHostDialog
        editHost={editHost}
        onClose={() => setEditHost(null)}
        editForm={editForm}
        setEditForm={setEditForm}
        proxies={proxies}
        hostGroups={hostGroups}
        editSaving={editSaving}
        onSave={() => void onEditSave()}
      />

      <ConfirmDelete
        open={!!confirmDelete}
        name={confirmDelete?.host ?? ""}
        onConfirm={() => confirmDelete && onDelete(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
      />

      {/* Manage Templates dialog */}
      <Dialog open={!!tplHost} onOpenChange={(v) => !v && setTplHost(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Templates — {tplHost?.host}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            {tplLoading && <Loader2 className="size-5 animate-spin text-text-muted" />}
            {!tplLoading && hostTemplates.length === 0 && (
              <p className="text-sm text-text-muted">No templates linked to this host.</p>
            )}
            {hostTemplates.map((tpl) => (
              <div key={tpl.templateid} className="flex items-center justify-between">
                <span className="text-sm text-text">{tpl.name}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Unlink template ${tpl.name}`}
                      onClick={() => void onUnlinkTemplate(tpl.templateid)}
                      className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Unlink template (removes inherited items)</TooltipContent>
                </Tooltip>
              </div>
            ))}

            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs text-text-muted">Link a new template</p>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <Label className="sr-only">Template</Label>
                  <Select value={tplLinkId || "__none__"} onValueChange={setTplLinkId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__" disabled>
                        Select…
                      </SelectItem>
                      {templates
                        .filter(
                          (tpl) => !hostTemplates.some((ht) => ht.templateid === tpl.templateid),
                        )
                        .map((tpl) => (
                          <SelectItem key={tpl.templateid} value={tpl.templateid}>
                            {tpl.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="sm"
                  disabled={!tplLinkId || tplLinkId === "__none__" || tplLinking}
                  onClick={() => void onLinkTemplate()}
                  className="shrink-0 normal-case"
                >
                  {tplLinking ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  Link
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTplHost(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HostDetailDrawer
        selectedHost={selectedHost}
        onClose={closeDrawer}
        drawerLoading={drawerLoading}
        drawerItems={drawerItems}
        drawerTriggers={drawerTriggers}
        drawerTemplates={drawerTemplates}
        isFavItem={isFavItem}
        isFavTrigger={isFavTrigger}
        onEdit={(h) => {
          closeDrawer();
          openEditHost(h);
        }}
        onToggleStatus={(h) => void onToggleHostStatus(h)}
        onDelete={(h) => {
          closeDrawer();
          setConfirmDelete(h);
        }}
      />

      <Toast state={toast} onClose={() => setToast((s) => ({ ...s, open: false }))} />
    </div>
  );
};
