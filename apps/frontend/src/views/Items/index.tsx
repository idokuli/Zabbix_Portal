"use client";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toast, type ToastState } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type Host } from "../../app/api";
import { hostsApi } from "../../app/api/hosts";
import type { TemplateItem } from "../../app/api/types";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { explainItemKey } from "../../app/zabbixKeyGlossary";
import { useFavorites } from "../../lib/favorites";
import { AddItemWizard } from "./AddItemWizard";
import { type BrowseSort, ItemsBrowseTable } from "./ItemsBrowseTable";
import type { ItemType } from "./itemTypes";
import type { PanelProps } from "./panels/shared";
import { Banner, Field, TextField } from "./panels/shared";
import { ALL_HOSTS, type AllItem } from "./shared";

const WHITESPACE_RE = /\s+/;

const matchesItemBrowseFilters = (
  item: AllItem,
  browseSearch: string,
  browseHostFilter: string,
) => {
  const words = browseSearch.toLowerCase().split(WHITESPACE_RE).filter(Boolean);
  const name = item.name.toLowerCase();
  const key = item.key_.toLowerCase();
  // Also match the plain-English explanation of the key (e.g. "network"
  // finds net.if.in[eth0] via "Incoming network traffic...") so search
  // isn't limited to literal Zabbix key syntax.
  const explanation = explainItemKey(item.key_)?.toLowerCase() ?? "";
  const matchesSearch =
    words.length === 0 ||
    words.every((w) => name.includes(w) || key.includes(w) || explanation.includes(w));
  const matchesHost =
    !browseHostFilter || browseHostFilter === ALL_HOSTS || item.hostname === browseHostFilter;
  return matchesSearch && matchesHost;
};

const TemplateItemsTab = ({
  templateItemSearch,
  onTemplateItemSearchChange,
  templatesLoading,
  selectedTemplateId,
  onSelectedTemplateIdChange,
  allTemplates,
  onReload,
  templateItemsLoading,
  tplFiltered,
  itemTypeNames,
  valueTypeNames,
  onEditItem,
  onDeleteRequest,
}: {
  templateItemSearch: string;
  onTemplateItemSearchChange: (v: string) => void;
  templatesLoading: boolean;
  selectedTemplateId: string;
  onSelectedTemplateIdChange: (v: string) => void;
  allTemplates: Array<{ templateid: string; name: string }>;
  onReload: () => void;
  templateItemsLoading: boolean;
  tplFiltered: TemplateItem[];
  itemTypeNames: Record<string, string>;
  valueTypeNames: Record<string, string>;
  onEditItem: (item: TemplateItem) => void;
  onDeleteRequest: (item: TemplateItem) => void;
}) => (
  <Card>
    <CardContent className="pt-4">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search items…"
            value={templateItemSearch}
            onChange={(e) => onTemplateItemSearchChange(e.target.value)}
            className="flex-1"
          />
          <div className="w-full sm:w-[300px]">
            <Combobox
              aria-label={templatesLoading ? "Loading templates…" : "Template"}
              placeholder={templatesLoading ? "Loading templates…" : "Select a template…"}
              loading={templatesLoading}
              value={selectedTemplateId}
              onChange={onSelectedTemplateIdChange}
              options={allTemplates.map((t) => ({ value: t.templateid, label: t.name }))}
            />
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Reload"
                onClick={onReload}
                disabled={!selectedTemplateId}
                className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
              >
                <RefreshCw className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Reload</TooltipContent>
          </Tooltip>
        </div>

        {!selectedTemplateId && (
          <p className="text-sm text-text-muted">Select a template to view its items.</p>
        )}

        {templateItemsLoading && <Loader2 className="size-5 animate-spin text-text-faint" />}

        {!templateItemsLoading && selectedTemplateId && tplFiltered.length === 0 && (
          <p className="text-sm text-text-muted">No items found on this template.</p>
        )}

        {!templateItemsLoading && tplFiltered.length > 0 && (
          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Value type</TableHead>
                  <TableHead>Interval</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[90px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {tplFiltered.map((item) => (
                  <TableRow key={item.itemid} className="hover:bg-transparent">
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="font-mono text-xs text-text-muted">{item.key_}</TableCell>
                    <TableCell>{itemTypeNames[item.type] ?? item.type}</TableCell>
                    <TableCell>{valueTypeNames[item.value_type] ?? item.value_type}</TableCell>
                    <TableCell>{item.delay}</TableCell>
                    <TableCell>
                      <Badge variant={item.status === "0" ? "success" : "neutral"}>
                        {item.status === "0" ? "Enabled" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-0.5">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="Edit"
                              onClick={() => onEditItem(item)}
                              className="cursor-pointer rounded p-1.5 text-text-faint hover:text-text"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Edit</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="Delete"
                              onClick={() => onDeleteRequest(item)}
                              className="cursor-pointer rounded p-1.5 text-text-faint hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Delete</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </CardContent>
  </Card>
);

export const Items = () => {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [hostsLoading, setHostsLoading] = useState(true);

  useEffect(() => {
    api
      .listHosts()
      .then((r) => setHosts(r.hosts))
      .catch(() => {})
      .finally(() => setHostsLoading(false));
  }, []);

  // ── Browse state ──────────────────────────────────────────────────────
  const [browseItems, setBrowseItems] = useState<AllItem[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseSearch, setBrowseSearch] = useState("");
  const [browseHostFilter, setBrowseHostFilter] = useState("");
  const [browseSort, setBrowseSort] = useState<BrowseSort>("default");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [addItemOpen, setAddItemOpen] = useState(false);

  // ── Edit / delete state ───────────────────────────────────────────────
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<AllItem | null>(null);
  const [editItem, setEditItem] = useState<AllItem | null>(null);
  const [editForm, setEditForm] = useState({ name: "", delay: "", status: "0", key_: "" });
  const [editSaving, setEditSaving] = useState(false);

  // ── Add item dialog ───────────────────────────────────────────────────
  const [itemType, setItemType] = useState<ItemType>("agent");

  // ── Toast ─────────────────────────────────────────────────────────────
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });
  const showToast = useCallback(
    (message: string, sev: "success" | "error") => setToast({ open: true, message, severity: sev }),
    [],
  );

  // browseHostFilter: "" = no host picked yet (load nothing), ALL_HOSTS = every host (an explicit
  // choice), otherwise one hostname. listAllItems omits the hostname param to mean every host.
  const onLoadAllItems = useCallback(
    async (hostFilter?: string) => {
      const filter = hostFilter ?? browseHostFilter;
      if (!filter) {
        setBrowseItems([]);
        return;
      }
      setBrowseLoading(true);
      try {
        const res = await api.listAllItems({
          limit: 2000,
          hostname: filter === ALL_HOSTS ? "" : filter,
        });
        setBrowseItems(res.items);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setBrowseLoading(false);
      }
    },
    [browseHostFilter, showToast],
  );

  useEffect(() => {
    void onLoadAllItems(browseHostFilter);
  }, [browseHostFilter, onLoadAllItems]);

  const { toggle: toggleFavItem, isFav: isFavItem } = useFavorites("favorite_items");

  // ── Main tab (Host Items / Template Items) ────────────────────────────
  const [mainTab, setMainTab] = useState<"host" | "template">("host");

  // ── Template Items tab state ──────────────────────────────────────────
  const [allTemplates, setAllTemplates] = useState<Array<{ templateid: string; name: string }>>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateItems, setTemplateItems] = useState<TemplateItem[]>([]);
  const [templateItemsLoading, setTemplateItemsLoading] = useState(false);
  const [templateItemSearch, setTemplateItemSearch] = useState("");

  const [addTplItemOpen, setAddTplItemOpen] = useState(false);
  const [addTplItemForm, setAddTplItemForm] = useState({
    name: "",
    key_: "",
    type_: "0",
    value_type: "3",
    delay: "1m",
    history: "31d",
    trends: "365d",
    units: "",
    description: "",
  });
  const [addTplItemSaving, setAddTplItemSaving] = useState(false);

  const [editTplItem, setEditTplItem] = useState<TemplateItem | null>(null);
  const [editTplForm, setEditTplForm] = useState({ name: "", delay: "", key_: "" });
  const [editTplSaving, setEditTplSaving] = useState(false);
  const [confirmDeleteTplItem, setConfirmDeleteTplItem] = useState<TemplateItem | null>(null);

  const loadAllTemplates = useCallback(() => {
    if (allTemplates.length > 0) {
      return;
    }
    setTemplatesLoading(true);
    hostsApi
      .listTemplates()
      .then((r) => setAllTemplates(r.templates.sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => {})
      .finally(() => setTemplatesLoading(false));
  }, [allTemplates.length]);

  const loadTemplateItems = useCallback((tid: string) => {
    if (!tid) {
      return;
    }
    setTemplateItemsLoading(true);
    hostsApi
      .getTemplateItems(tid)
      .then((r) => setTemplateItems(r.items))
      .catch(() => {})
      .finally(() => setTemplateItemsLoading(false));
  }, []);

  useEffect(() => {
    if (mainTab === "template") {
      loadAllTemplates();
    }
  }, [mainTab, loadAllTemplates]);

  useEffect(() => {
    if (selectedTemplateId) {
      loadTemplateItems(selectedTemplateId);
    } else {
      setTemplateItems([]);
    }
  }, [selectedTemplateId, loadTemplateItems]);

  const ITEM_TYPE_NAMES: Record<string, string> = {
    "0": "Agent",
    "1": "SNMPv1",
    "2": "Trapper",
    "3": "Simple check",
    "4": "SNMPv2c",
    "5": "Internal",
    "6": "SNMPv3",
    "7": "Agent (active)",
    "10": "External check",
    "11": "DB monitor",
    "13": "SNMP trap",
    "14": "JMX agent",
    "15": "Calculated",
    "16": "Dependent",
    "17": "HTTP agent",
    "18": "SNMP agent",
    "19": "Script",
    "20": "Browser",
  };

  const VALUE_TYPE_NAMES: Record<string, string> = {
    "0": "Numeric (float)",
    "1": "Character",
    "2": "Log",
    "3": "Numeric (uint)",
    "4": "Text",
  };

  const browseFiltered = browseItems
    .filter((item) => matchesItemBrowseFilters(item, browseSearch, browseHostFilter))
    .sort(
      (a, b) =>
        (isFavItem(a.itemid) ? 0 : 1) - (isFavItem(b.itemid) ? 0 : 1) ||
        (browseSort === "newest" ? Number(b.itemid) - Number(a.itemid) : 0),
    );

  const onDeleteItem = async (itemid: string) => {
    try {
      await api.deleteItem(itemid);
      setBrowseItems((prev) => prev.filter((i) => i.itemid !== itemid));
      showToast("Item deleted.", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const panelProps: PanelProps = {
    hosts,
    hostsLoading,
    showToast,
    onSuccess: () => {
      void onLoadAllItems();
    },
  };

  const tplFiltered = templateItems.filter((i) => {
    const q = templateItemSearch.toLowerCase();
    return !q || i.name.toLowerCase().includes(q) || i.key_.toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">Items</h1>
          <p className="mt-0.5 text-sm text-text-muted">
            Manage monitoring items and service health monitors.
          </p>
        </div>
        {mainTab === "host" ? (
          <Button onClick={() => setAddItemOpen(true)}>
            <Plus className="size-4" />
            Add Item
          </Button>
        ) : (
          <Button disabled={!selectedTemplateId} onClick={() => setAddTplItemOpen(true)}>
            <Plus className="size-4" />
            Add Item to Template
          </Button>
        )}
      </div>

      <Tabs value={mainTab} onValueChange={(v) => setMainTab(v as "host" | "template")}>
        <TabsList>
          <TabsTrigger value="host">Host Items</TabsTrigger>
          <TabsTrigger value="template">Template Items</TabsTrigger>
        </TabsList>

        <TabsContent value="host">
          <Card>
            <CardContent className="pt-4">
              <ItemsBrowseTable
                items={browseFiltered}
                allCount={browseItems.length}
                loading={browseLoading}
                browseSearch={browseSearch}
                onSearchChange={setBrowseSearch}
                browseHostFilter={browseHostFilter}
                onHostFilterChange={setBrowseHostFilter}
                sort={browseSort}
                onSortChange={setBrowseSort}
                hosts={hosts}
                selectedItemId={selectedItemId}
                onSelectItem={setSelectedItemId}
                onEdit={(item) => {
                  setEditItem(item);
                  setEditForm({
                    name: item.name,
                    delay: item.delay,
                    status: item.status,
                    key_: item.key_,
                  });
                }}
                onDelete={setConfirmDeleteItem}
                isFav={isFavItem}
                toggleFav={toggleFavItem}
                onRefresh={() => void onLoadAllItems()}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="template">
          <TemplateItemsTab
            templateItemSearch={templateItemSearch}
            onTemplateItemSearchChange={setTemplateItemSearch}
            templatesLoading={templatesLoading}
            selectedTemplateId={selectedTemplateId}
            onSelectedTemplateIdChange={setSelectedTemplateId}
            allTemplates={allTemplates}
            onReload={() => selectedTemplateId && loadTemplateItems(selectedTemplateId)}
            templateItemsLoading={templateItemsLoading}
            tplFiltered={tplFiltered}
            itemTypeNames={ITEM_TYPE_NAMES}
            valueTypeNames={VALUE_TYPE_NAMES}
            onEditItem={(item) => {
              setEditTplItem(item);
              setEditTplForm({ name: item.name, delay: item.delay, key_: item.key_ });
            }}
            onDeleteRequest={setConfirmDeleteTplItem}
          />
        </TabsContent>
      </Tabs>

      {/* ── Add item to template dialog ── */}
      <Dialog open={addTplItemOpen} onOpenChange={setAddTplItemOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Item to Template</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <TextField
              label="Item name"
              value={addTplItemForm.name}
              onChange={(v) => setAddTplItemForm((f) => ({ ...f, name: v }))}
            />
            <TextField
              label="Item key"
              placeholder="e.g. agent.version"
              value={addTplItemForm.key_}
              onChange={(v) => setAddTplItemForm((f) => ({ ...f, key_: v }))}
            />
            <Field label="Item type">
              {(id) => (
                <Select
                  value={addTplItemForm.type_}
                  onValueChange={(v) => setAddTplItemForm((f) => ({ ...f, type_: v }))}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ITEM_TYPE_NAMES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Value type">
              {(id) => (
                <Select
                  value={addTplItemForm.value_type}
                  onValueChange={(v) => setAddTplItemForm((f) => ({ ...f, value_type: v }))}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(VALUE_TYPE_NAMES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <div className="flex gap-3">
              <TextField
                label="Interval"
                value={addTplItemForm.delay}
                onChange={(v) => setAddTplItemForm((f) => ({ ...f, delay: v }))}
                className="flex w-28 shrink-0 flex-col gap-1.5"
              />
              <TextField
                label="History"
                value={addTplItemForm.history}
                onChange={(v) => setAddTplItemForm((f) => ({ ...f, history: v }))}
                className="flex w-28 shrink-0 flex-col gap-1.5"
              />
              <TextField
                label="Trends"
                value={addTplItemForm.trends}
                onChange={(v) => setAddTplItemForm((f) => ({ ...f, trends: v }))}
                className="flex w-28 shrink-0 flex-col gap-1.5"
              />
            </div>
            <TextField
              label="Units (optional)"
              value={addTplItemForm.units}
              onChange={(v) => setAddTplItemForm((f) => ({ ...f, units: v }))}
            />
            <Field label="Description (optional)">
              {(id) => (
                <Textarea
                  id={id}
                  rows={2}
                  value={addTplItemForm.description}
                  onChange={(e) =>
                    setAddTplItemForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              )}
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddTplItemOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={addTplItemSaving || !addTplItemForm.name || !addTplItemForm.key_}
              onClick={async () => {
                setAddTplItemSaving(true);
                try {
                  await hostsApi.addTemplateItem(selectedTemplateId, {
                    name: addTplItemForm.name,
                    key_: addTplItemForm.key_,
                    type_: Number.parseInt(addTplItemForm.type_, 10),
                    value_type: Number.parseInt(addTplItemForm.value_type, 10),
                    delay: addTplItemForm.delay,
                    history: addTplItemForm.history,
                    trends: addTplItemForm.trends,
                    units: addTplItemForm.units || undefined,
                    description: addTplItemForm.description || undefined,
                  });
                  showToast("Item added to template.", "success");
                  setAddTplItemOpen(false);
                  setAddTplItemForm({
                    name: "",
                    key_: "",
                    type_: "0",
                    value_type: "3",
                    delay: "1m",
                    history: "31d",
                    trends: "365d",
                    units: "",
                    description: "",
                  });
                  loadTemplateItems(selectedTemplateId);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : String(e), "error");
                } finally {
                  setAddTplItemSaving(false);
                }
              }}
            >
              {addTplItemSaving ? <Loader2 className="size-4 animate-spin" /> : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit template item dialog ── */}
      <Dialog open={!!editTplItem} onOpenChange={(v) => !v && setEditTplItem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Template Item</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <TextField
              label="Item name"
              value={editTplForm.name}
              onChange={(v) => setEditTplForm((f) => ({ ...f, name: v }))}
            />
            <TextField
              label="Item key"
              value={editTplForm.key_}
              onChange={(v) => setEditTplForm((f) => ({ ...f, key_: v }))}
            />
            <TextField
              label="Interval"
              value={editTplForm.delay}
              onChange={(v) => setEditTplForm((f) => ({ ...f, delay: v }))}
              className="flex w-36 shrink-0 flex-col gap-1.5"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTplItem(null)}>
              Cancel
            </Button>
            <Button
              disabled={editTplSaving || !editTplForm.name}
              onClick={async () => {
                if (!editTplItem) {
                  return;
                }
                setEditTplSaving(true);
                try {
                  const keyChanged = editTplForm.key_ !== editTplItem.key_;
                  await hostsApi.updateTemplateItem(selectedTemplateId, editTplItem.itemid, {
                    name: editTplForm.name,
                    delay: editTplForm.delay || undefined,
                    key_: keyChanged ? editTplForm.key_ : undefined,
                  });
                  showToast("Template item updated.", "success");
                  setEditTplItem(null);
                  loadTemplateItems(selectedTemplateId);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : String(e), "error");
                } finally {
                  setEditTplSaving(false);
                }
              }}
            >
              {editTplSaving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={confirmDeleteTplItem !== null}
        name={confirmDeleteTplItem?.name ?? ""}
        onConfirm={async () => {
          if (!confirmDeleteTplItem) {
            return;
          }
          try {
            await hostsApi.deleteTemplateItem(selectedTemplateId, confirmDeleteTplItem.itemid);
            showToast("Template item deleted.", "success");
            setTemplateItems((prev) =>
              prev.filter((i) => i.itemid !== confirmDeleteTplItem.itemid),
            );
          } catch (e) {
            showToast(e instanceof Error ? e.message : String(e), "error");
          } finally {
            setConfirmDeleteTplItem(null);
          }
        }}
        onClose={() => setConfirmDeleteTplItem(null)}
      />

      {/* ── Add item wizard ── */}
      <AddItemWizard
        open={addItemOpen}
        onOpenChange={setAddItemOpen}
        itemType={itemType}
        setItemType={setItemType}
        panelProps={panelProps}
      />

      {/* ── Edit item dialog ── */}
      <Dialog open={!!editItem} onOpenChange={(v) => !v && setEditItem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit item</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <TextField
              label="Name *"
              value={editForm.name}
              onChange={(v) => setEditForm((f) => ({ ...f, name: v }))}
            />
            <Field
              label="Item key (condition)"
              hint="The Zabbix item key that defines what data is collected. Changing this may clear existing history."
            >
              {(id) => (
                <Input
                  id={id}
                  className="font-mono text-[0.8rem]"
                  value={editForm.key_}
                  onChange={(e) => setEditForm((f) => ({ ...f, key_: e.target.value }))}
                />
              )}
            </Field>
            <TextField
              label="Update interval"
              hint="e.g. 1m, 30s, 5m"
              value={editForm.delay}
              onChange={(v) => setEditForm((f) => ({ ...f, delay: v }))}
            />
            <Field label="Status">
              {(id) => (
                <Select
                  value={editForm.status}
                  onValueChange={(v) => setEditForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Enabled</SelectItem>
                    <SelectItem value="1">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </Field>
            {editItem?.state === "1" && (
              <Banner tone="warning">
                This item is <strong>Not Supported</strong> — the agent returned an error for the
                current key. Fix the key above to resolve it.
              </Banner>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>
              Cancel
            </Button>
            <Button
              disabled={editSaving || !editForm.name.trim() || !editForm.key_.trim()}
              onClick={async () => {
                if (!editItem) {
                  return;
                }
                setEditSaving(true);
                try {
                  const keyChanged = editForm.key_ !== editItem.key_;
                  await api.updateItem(editItem.itemid, {
                    name: editForm.name,
                    delay: editForm.delay || undefined,
                    status: editForm.status,
                    key_: keyChanged ? editForm.key_ : undefined,
                  });
                  showToast("Item updated.", "success");
                  setEditItem(null);
                  void onLoadAllItems(browseHostFilter || undefined);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : String(e), "error");
                } finally {
                  setEditSaving(false);
                }
              }}
            >
              {editSaving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={confirmDeleteItem !== null}
        name={confirmDeleteItem?.name ?? ""}
        onConfirm={async () => {
          if (!confirmDeleteItem) {
            return;
          }
          await onDeleteItem(confirmDeleteItem.itemid);
          setConfirmDeleteItem(null);
        }}
        onClose={() => setConfirmDeleteItem(null)}
      />

      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};
