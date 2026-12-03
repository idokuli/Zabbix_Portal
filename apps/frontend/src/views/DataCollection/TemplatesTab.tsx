"use client";
import { Loader2, Pencil, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import type { TemplateItem } from "../../app/api/types";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { generateId } from "../../app/utils";
import { ConfirmDelete, type DcTemplate, type TemplateGroup } from "./shared";

type TemplateDetail = {
  templateid: string;
  name: string;
  visible_name: string;
  description: string;
  item_count: number;
  groups: Array<{ groupid: string; name: string }>;
  linked_templates: Array<{ templateid: string; name: string }>;
  tags: Array<{ tag: string; value: string }>;
  macros: Array<{ macro: string; value: string; description: string }>;
  hosts?: Array<{ hostid: string; host: string; name: string }>;
};

const makeEmptyTemplateForm = () => ({
  name: "",
  visible_name: "",
  group_ids: [] as string[],
  template_ids: [] as string[],
  description: "",
  tags: [] as Array<{ _key: string; tag: string; value: string }>,
  macros: [] as Array<{ _key: string; macro: string; value: string; description: string }>,
});

const IconBtn = ({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={
          danger
            ? "cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
            : "cursor-pointer rounded p-1 text-text-muted hover:text-text"
        }
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

const TemplateRow = ({
  t,
  onOpenDetail,
  onDeleteRequest,
}: {
  t: DcTemplate;
  onOpenDetail: (t: DcTemplate) => void;
  onDeleteRequest: (t: DcTemplate) => void;
}) => (
  <TableRow>
    <TableCell className="font-medium">{t.name}</TableCell>
    <TableCell>
      <div className="flex flex-wrap gap-1">
        {t.groups.map((g) => (
          <Badge key={g.groupid} variant="neutral">
            {g.name}
          </Badge>
        ))}
      </div>
    </TableCell>
    <TableCell>
      <div className="flex flex-wrap gap-1">
        {t.linked_templates.map((lt) => (
          <Badge key={lt.templateid} variant="accent">
            {lt.name}
          </Badge>
        ))}
        {t.linked_templates.length === 0 && <span className="text-text-faint">—</span>}
      </div>
    </TableCell>
    <TableCell className="tabular-nums">
      {t.host_count ? (
        t.host_count
      ) : (
        <span className="text-text-faint" title="No host uses this template">
          0
        </span>
      )}
    </TableCell>
    <TableCell>
      <div className="flex gap-0.5">
        <IconBtn label={`View / edit ${t.name}`} onClick={() => void onOpenDetail(t)}>
          <Pencil className="size-[15px]" />
        </IconBtn>
        <IconBtn label={`Delete ${t.name}`} danger onClick={() => onDeleteRequest(t)}>
          <Trash2 className="size-[15px]" />
        </IconBtn>
      </div>
    </TableCell>
  </TableRow>
);

type TagEntry = { _key: string; tag: string; value: string };
type MacroEntry = { _key: string; macro: string; value: string; description: string };
type TemplateFormState = {
  name: string;
  visible_name: string;
  description: string;
  group_ids: string[];
  template_ids: string[];
  tags: TagEntry[];
  macros: MacroEntry[];
};

const RemoveBtn = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    aria-label="Remove row"
    onClick={onClick}
    className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
  >
    <Trash2 className="size-3.5" />
  </button>
);

const TagsEditor = ({
  tags,
  onChange,
}: {
  tags: TagEntry[];
  onChange: (updater: (tags: TagEntry[]) => TagEntry[]) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-sm text-text-muted">
      Template-level tags applied to all problems from this template:
    </p>
    {tags.map((tag, idx) => (
      <div key={tag._key} className="flex items-center gap-2">
        <Input
          aria-label="Tag name"
          placeholder="Name"
          value={tag.tag}
          onChange={(e) =>
            onChange((prev) => prev.map((t, i) => (i === idx ? { ...t, tag: e.target.value } : t)))
          }
        />
        <Input
          aria-label="Tag value"
          placeholder="Value"
          value={tag.value}
          onChange={(e) =>
            onChange((prev) =>
              prev.map((t, i) => (i === idx ? { ...t, value: e.target.value } : t)),
            )
          }
        />
        <RemoveBtn onClick={() => onChange((prev) => prev.filter((_, i) => i !== idx))} />
      </div>
    ))}
    <div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onChange((prev) => [...prev, { _key: generateId(), tag: "", value: "" }])}
      >
        <Plus className="size-4" />
        Add tag
      </Button>
    </div>
  </div>
);

const MacrosEditor = ({
  macros,
  onChange,
}: {
  macros: MacroEntry[];
  onChange: (updater: (macros: MacroEntry[]) => MacroEntry[]) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-sm text-text-muted">User macros defined at the template level:</p>
    {macros.map((macro, idx) => (
      <div key={macro._key} className="flex items-center gap-2">
        <Input
          aria-label="Macro"
          placeholder="{$MACRO_NAME}"
          value={macro.macro}
          onChange={(e) =>
            onChange((prev) =>
              prev.map((m, i) => (i === idx ? { ...m, macro: e.target.value } : m)),
            )
          }
        />
        <Input
          aria-label="Value"
          placeholder="Value"
          value={macro.value}
          onChange={(e) =>
            onChange((prev) =>
              prev.map((m, i) => (i === idx ? { ...m, value: e.target.value } : m)),
            )
          }
        />
        <Input
          aria-label="Description"
          placeholder="Description"
          value={macro.description}
          onChange={(e) =>
            onChange((prev) =>
              prev.map((m, i) => (i === idx ? { ...m, description: e.target.value } : m)),
            )
          }
        />
        <RemoveBtn onClick={() => onChange((prev) => prev.filter((_, i) => i !== idx))} />
      </div>
    ))}
    <div>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          onChange((prev) => [
            ...prev,
            { _key: generateId(), macro: "", value: "", description: "" },
          ])
        }
      >
        <Plus className="size-4" />
        Add macro
      </Button>
    </div>
  </div>
);

const TemplateGroupsAndLinksFields = ({
  groupIds,
  onGroupIdsChange,
  templateIds,
  onTemplateIdsChange,
  tplGroups,
  templates,
  excludeTemplateId,
  groupsRequired = true,
}: {
  groupIds: string[];
  onGroupIdsChange: (ids: string[]) => void;
  templateIds: string[];
  onTemplateIdsChange: (ids: string[]) => void;
  tplGroups: TemplateGroup[];
  templates: DcTemplate[];
  excludeTemplateId?: string;
  groupsRequired?: boolean;
}) => (
  <>
    <div className="flex flex-col gap-1.5">
      <Label>{groupsRequired ? "Template groups *" : "Template groups"}</Label>
      <MultiSelect
        options={tplGroups.map((g) => ({ value: g.groupid, label: g.name }))}
        value={groupIds}
        onChange={onGroupIdsChange}
        placeholder="Select template groups…"
      />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label>Linked templates</Label>
      <MultiSelect
        options={templates
          .filter((t) => t.templateid !== excludeTemplateId)
          .map((t) => ({ value: t.templateid, label: t.name }))}
        value={templateIds}
        onChange={onTemplateIdsChange}
        placeholder="Select templates to link…"
      />
    </div>
  </>
);

const TemplateBasicFields = ({
  form,
  setForm,
  nameRequired,
  children,
}: {
  form: TemplateFormState;
  setForm: Dispatch<SetStateAction<TemplateFormState>>;
  nameRequired: boolean;
  children: React.ReactNode;
}) => (
  <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-1.5">
      <Label>{nameRequired ? "Template name *" : "Template name"}</Label>
      <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
      <p className="text-xs text-text-muted">Technical name used in Zabbix API and expressions</p>
    </div>
    <div className="flex flex-col gap-1.5">
      <Label>Visible name</Label>
      <Input
        value={form.visible_name}
        onChange={(e) => setForm((f) => ({ ...f, visible_name: e.target.value }))}
      />
      <p className="text-xs text-text-muted">
        Display name shown in the UI (defaults to template name if empty)
      </p>
    </div>
    {children}
    <div className="flex flex-col gap-1.5">
      <Label>Description</Label>
      <Textarea
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        rows={3}
      />
    </div>
  </div>
);

const CreateTemplateDialog = ({
  open,
  onClose,
  form,
  setForm,
  tplGroups,
  templates,
  dialogTab,
  setDialogTab,
  saving,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  form: TemplateFormState;
  setForm: Dispatch<SetStateAction<TemplateFormState>>;
  tplGroups: TemplateGroup[];
  templates: DcTemplate[];
  dialogTab: number;
  setDialogTab: (v: number) => void;
  saving: boolean;
  onCreate: () => void;
}) => (
  <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Create template</DialogTitle>
      </DialogHeader>
      <Tabs value={String(dialogTab)} onValueChange={(v) => setDialogTab(Number(v))}>
        <TabsList>
          <TabsTrigger value="0">Template</TabsTrigger>
          <TabsTrigger value="1">Tags</TabsTrigger>
          <TabsTrigger value="2">Macros</TabsTrigger>
          <TabsTrigger value="3">Value mapping</TabsTrigger>
        </TabsList>
        <div className="min-h-[300px] pt-4">
          <TabsContent value="0">
            <TemplateBasicFields form={form} setForm={setForm} nameRequired>
              <TemplateGroupsAndLinksFields
                groupIds={form.group_ids}
                onGroupIdsChange={(ids) => setForm((f) => ({ ...f, group_ids: ids }))}
                templateIds={form.template_ids}
                onTemplateIdsChange={(ids) => setForm((f) => ({ ...f, template_ids: ids }))}
                tplGroups={tplGroups}
                templates={templates}
              />
            </TemplateBasicFields>
          </TabsContent>
          <TabsContent value="1">
            <TagsEditor
              tags={form.tags}
              onChange={(updater) => setForm((f) => ({ ...f, tags: updater(f.tags) }))}
            />
          </TabsContent>
          <TabsContent value="2">
            <MacrosEditor
              macros={form.macros}
              onChange={(updater) => setForm((f) => ({ ...f, macros: updater(f.macros) }))}
            />
          </TabsContent>
          <TabsContent value="3">
            <div className="rounded-[var(--radius-md)] border border-info/30 bg-info-soft px-3 py-2 text-sm text-info">
              Value mappings are configured per-item after the template is created. Use the Items
              view to add value maps to individual items within this template.
            </div>
          </TabsContent>
        </div>
      </Tabs>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={onCreate}
          disabled={saving || !form.name.trim() || form.group_ids.length === 0}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const TemplateHostsTab = ({
  hosts,
}: {
  hosts: Array<{ hostid: string; host: string; name: string }>;
}) =>
  hosts.length === 0 ? (
    <p className="py-6 text-center text-sm text-text-muted">
      No host uses this template directly. Hosts that get it through another template are not listed
      here.
    </p>
  ) : (
    <ul className="divide-y divide-border/50">
      {hosts.map((h) => (
        <li key={h.hostid}>
          <Link
            href={`/hosts?host=${encodeURIComponent(h.host)}`}
            className="block py-2 text-sm hover:underline"
          >
            {h.name}
          </Link>
        </li>
      ))}
    </ul>
  );

const TemplateItemsTab = ({
  tplItems,
  itemsLoading,
  onAddItemRequest,
  onEditItemRequest,
  onDeleteItemRequest,
}: {
  tplItems: TemplateItem[];
  itemsLoading: boolean;
  onAddItemRequest: () => void;
  onEditItemRequest: (item: TemplateItem) => void;
  onDeleteItemRequest: (item: TemplateItem) => void;
}) => (
  <div>
    <div className="mb-2 flex items-center justify-between">
      <p className="text-sm text-text-muted">
        Items defined directly on this template (not inherited):
      </p>
      <Button variant="outline" size="sm" onClick={onAddItemRequest}>
        <Plus className="size-4" />
        Add item
      </Button>
    </div>
    {itemsLoading ? (
      <div className="flex justify-center py-6">
        <Loader2 className="size-5 animate-spin text-text-faint" />
      </div>
    ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Key</TableHead>
            <TableHead>Interval</TableHead>
            <TableHead className="w-[80px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tplItems.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={4} className="py-4 text-text-muted">
                No items found.
              </TableCell>
            </TableRow>
          ) : (
            tplItems.map((item) => (
              <TableRow key={item.itemid}>
                <TableCell className="font-medium">{item.name}</TableCell>
                <TableCell className="font-mono text-xs">{item.key_}</TableCell>
                <TableCell>{item.delay}</TableCell>
                <TableCell>
                  <div className="flex gap-0.5">
                    <IconBtn label={`Edit ${item.name}`} onClick={() => onEditItemRequest(item)}>
                      <Pencil className="size-[15px]" />
                    </IconBtn>
                    <IconBtn
                      label={`Delete ${item.name}`}
                      danger
                      onClick={() => onDeleteItemRequest(item)}
                    >
                      <Trash2 className="size-[15px]" />
                    </IconBtn>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    )}
  </div>
);

const TemplateDetailDialog = ({
  open,
  onClose,
  detail,
  detailLoading,
  detailSaving,
  detailTab,
  setDetailTab,
  editForm,
  setEditForm,
  tplGroups,
  templates,
  tplItems,
  itemsLoading,
  onSave,
  onAddItemRequest,
  onEditItemRequest,
  onDeleteItemRequest,
}: {
  open: boolean;
  onClose: () => void;
  detail: TemplateDetail | null;
  detailLoading: boolean;
  detailSaving: boolean;
  detailTab: number;
  setDetailTab: (v: number) => void;
  editForm: TemplateFormState;
  setEditForm: Dispatch<SetStateAction<TemplateFormState>>;
  tplGroups: TemplateGroup[];
  templates: DcTemplate[];
  tplItems: TemplateItem[];
  itemsLoading: boolean;
  onSave: () => void;
  onAddItemRequest: () => void;
  onEditItemRequest: (item: TemplateItem) => void;
  onDeleteItemRequest: (item: TemplateItem) => void;
}) => (
  <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-4xl">
      <DialogHeader>
        <DialogTitle>{detail ? detail.name : "Template detail"}</DialogTitle>
      </DialogHeader>

      {detailLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 animate-spin text-text-faint" />
        </div>
      )}

      {!detailLoading && detail && (
        <>
          <Tabs value={String(detailTab)} onValueChange={(v) => setDetailTab(Number(v))}>
            <TabsList>
              <TabsTrigger value="0">Template</TabsTrigger>
              <TabsTrigger value="1">Tags</TabsTrigger>
              <TabsTrigger value="2">Macros</TabsTrigger>
              <TabsTrigger value="3">{`Items (${tplItems.length})`}</TabsTrigger>
              <TabsTrigger value="4">{`Hosts (${detail.hosts?.length ?? 0})`}</TabsTrigger>
            </TabsList>
            <div className="min-h-[320px] pt-4">
              <TabsContent value="0">
                <TemplateBasicFields form={editForm} setForm={setEditForm} nameRequired={false}>
                  <TemplateGroupsAndLinksFields
                    groupIds={editForm.group_ids}
                    onGroupIdsChange={(ids) => setEditForm((f) => ({ ...f, group_ids: ids }))}
                    templateIds={editForm.template_ids}
                    onTemplateIdsChange={(ids) => setEditForm((f) => ({ ...f, template_ids: ids }))}
                    tplGroups={tplGroups}
                    templates={templates}
                    excludeTemplateId={detail.templateid}
                    groupsRequired={false}
                  />
                </TemplateBasicFields>
              </TabsContent>
              <TabsContent value="1">
                <TagsEditor
                  tags={editForm.tags}
                  onChange={(updater) => setEditForm((f) => ({ ...f, tags: updater(f.tags) }))}
                />
              </TabsContent>
              <TabsContent value="2">
                <MacrosEditor
                  macros={editForm.macros}
                  onChange={(updater) => setEditForm((f) => ({ ...f, macros: updater(f.macros) }))}
                />
              </TabsContent>
              <TabsContent value="3">
                <TemplateItemsTab
                  tplItems={tplItems}
                  itemsLoading={itemsLoading}
                  onAddItemRequest={onAddItemRequest}
                  onEditItemRequest={onEditItemRequest}
                  onDeleteItemRequest={onDeleteItemRequest}
                />
              </TabsContent>
              <TabsContent value="4">
                <TemplateHostsTab hosts={detail.hosts ?? []} />
              </TabsContent>
            </div>
          </Tabs>

          {detailTab < 3 && (
            <DialogFooter className="border-t border-border pt-4">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={onSave}
                disabled={detailSaving || !editForm.name.trim() || editForm.group_ids.length === 0}
              >
                {detailSaving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save
              </Button>
            </DialogFooter>
          )}
        </>
      )}
    </DialogContent>
  </Dialog>
);

// How many other templates link to this one (they would lose what it gives them).
const linkedFrom = (t: DcTemplate, all: DcTemplate[]): number =>
  all.filter(
    (o) =>
      o.templateid !== t.templateid &&
      o.linked_templates.some((l) => l.templateid === t.templateid),
  ).length;

export const TemplatesTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [templates, setTemplates] = useState<DcTemplate[]>([]);
  const [tplGroups, setTplGroups] = useState<TemplateGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DcTemplate | null>(null);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(makeEmptyTemplateForm());
  const [dialogTab, setDialogTab] = useState(0);
  const tick = useRefreshTick();

  // Detail drawer
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailTab, setDetailTab] = useState(0);
  const [detail, setDetail] = useState<TemplateDetail | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    visible_name: "",
    description: "",
    group_ids: [] as string[],
    template_ids: [] as string[],
    tags: [] as Array<{ _key: string; tag: string; value: string }>,
    macros: [] as Array<{ _key: string; macro: string; value: string; description: string }>,
  });

  // Template items (Items tab)
  const [tplItems, setTplItems] = useState<TemplateItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addItemSaving, setAddItemSaving] = useState(false);
  const [addItemForm, setAddItemForm] = useState({
    name: "",
    key_: "",
    delay: "1m",
    history: "7d",
    trends: "365d",
    units: "",
    description: "",
  });
  const [itemDeleteTarget, setItemDeleteTarget] = useState<TemplateItem | null>(null);
  const [editItemTarget, setEditItemTarget] = useState<TemplateItem | null>(null);
  const [editItemForm, setEditItemForm] = useState({ name: "", delay: "", key_: "" });

  const loadTplItems = useCallback(
    async (templateid: string) => {
      setItemsLoading(true);
      try {
        const res = await api.getTemplateItems(templateid);
        setTplItems(res.items);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setItemsLoading(false);
      }
    },
    [showToast],
  );

  const openDetail = async (t: DcTemplate) => {
    setDetailOpen(true);
    setDetailTab(0);
    setDetail(null);
    setTplItems([]);
    setDetailLoading(true);
    try {
      const [d, itemsRes] = await Promise.all([
        api.getDcTemplate(t.templateid),
        api.getTemplateItems(t.templateid),
      ]);
      setDetail(d);
      setTplItems(itemsRes.items);
      setEditForm({
        name: d.name,
        visible_name: d.visible_name,
        description: d.description,
        group_ids: d.groups.map((g) => g.groupid),
        template_ids: d.linked_templates.map((lt) => lt.templateid),
        tags: d.tags.map((tg) => ({ _key: generateId(), tag: tg.tag, value: tg.value })),
        macros: d.macros.map((m) => ({
          _key: generateId(),
          macro: m.macro,
          value: m.value,
          description: m.description,
        })),
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const onSaveDetail = async () => {
    if (!detail) {
      return;
    }
    setDetailSaving(true);
    try {
      await api.updateDcTemplate(detail.templateid, {
        name: editForm.name,
        visible_name: editForm.visible_name || editForm.name,
        description: editForm.description,
        group_ids: editForm.group_ids,
        template_ids: editForm.template_ids,
        tags: editForm.tags.filter((t) => t.tag).map(({ tag, value }) => ({ tag, value })),
        macros: editForm.macros
          .filter((m) => m.macro)
          .map(({ macro, value, description }) => ({ macro, value, description })),
      });
      showToast("Template updated.", "success");
      setDetailOpen(false);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setDetailSaving(false);
    }
  };

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [tr, gr] = await Promise.all([api.listDcTemplates(), api.listTemplateGroups()]);
        setTemplates(tr.templates);
        setTplGroups(gr.groups);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const filtered = templates.filter(
    (t) => !search || t.name.toLowerCase().includes(search.toLowerCase()),
  );

  const openAdd = () => {
    setForm(makeEmptyTemplateForm());
    setDialogTab(0);
    setAddOpen(true);
  };

  const onSave = async () => {
    setSaving(true);
    try {
      await api.createDcTemplate({
        name: form.name,
        visible_name: form.visible_name || undefined,
        group_ids: form.group_ids,
        template_ids: form.template_ids.length > 0 ? form.template_ids : undefined,
        description: form.description || undefined,
        tags:
          form.tags.filter((t) => t.tag).length > 0
            ? form.tags.filter((t) => t.tag).map(({ tag, value }) => ({ tag, value }))
            : undefined,
        macros:
          form.macros.filter((m) => m.macro).length > 0
            ? form.macros
                .filter((m) => m.macro)
                .map(({ macro, value, description }) => ({ macro, value, description }))
            : undefined,
      });
      showToast("Template created.", "success");
      setAddOpen(false);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await api.deleteDcTemplate(deleteTarget.templateid);
      showToast("Template deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title="Templates"
        description="Manage reusable sets of items, triggers, and graphs applied to monitored hosts."
        count={filtered.length}
        loading={loading}
      />
      <div className="mb-3 flex items-center gap-3">
        <Input
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Refresh"
              onClick={() => void load()}
              disabled={loading}
              className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
            >
              <RefreshCw className="size-[18px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Refresh</TooltipContent>
        </Tooltip>
        <Button size="sm" onClick={openAdd}>
          <Plus className="size-4" />
          Add
        </Button>
      </div>
      <div className="ov-scrollbar max-h-[480px] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Groups</TableHead>
              <TableHead>Linked templates</TableHead>
              <TableHead className="w-[80px]">Hosts</TableHead>
              <TableHead className="w-[80px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && !loading ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-4 text-text-muted">
                  No templates found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((t) => (
                <TemplateRow
                  key={t.templateid}
                  t={t}
                  onOpenDetail={openDetail}
                  onDeleteRequest={setDeleteTarget}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <CreateTemplateDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        form={form}
        setForm={setForm}
        tplGroups={tplGroups}
        templates={templates}
        dialogTab={dialogTab}
        setDialogTab={setDialogTab}
        saving={saving}
        onCreate={() => void onSave()}
      />

      <TemplateDetailDialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        detail={detail}
        detailLoading={detailLoading}
        detailSaving={detailSaving}
        detailTab={detailTab}
        setDetailTab={setDetailTab}
        editForm={editForm}
        setEditForm={setEditForm}
        tplGroups={tplGroups}
        templates={templates}
        tplItems={tplItems}
        itemsLoading={itemsLoading}
        onSave={() => void onSaveDetail()}
        onAddItemRequest={() => {
          setAddItemForm({
            name: "",
            key_: "",
            delay: "1m",
            history: "7d",
            trends: "365d",
            units: "",
            description: "",
          });
          setAddItemOpen(true);
        }}
        onEditItemRequest={(item) => {
          setEditItemTarget(item);
          setEditItemForm({ name: item.name, delay: item.delay, key_: item.key_ });
        }}
        onDeleteItemRequest={setItemDeleteTarget}
      />

      <Dialog open={addItemOpen} onOpenChange={(v) => !v && setAddItemOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add item to template</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name *</Label>
              <Input
                value={addItemForm.name}
                onChange={(e) => setAddItemForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Key *</Label>
              <Input
                placeholder="system.cpu.load[percpu,avg1]"
                value={addItemForm.key_}
                onChange={(e) => setAddItemForm((f) => ({ ...f, key_: e.target.value }))}
              />
            </div>
            <div className="flex gap-2">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Update interval</Label>
                <Input
                  value={addItemForm.delay}
                  onChange={(e) => setAddItemForm((f) => ({ ...f, delay: e.target.value }))}
                />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>History</Label>
                <Input
                  value={addItemForm.history}
                  onChange={(e) => setAddItemForm((f) => ({ ...f, history: e.target.value }))}
                />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Trends</Label>
                <Input
                  value={addItemForm.trends}
                  onChange={(e) => setAddItemForm((f) => ({ ...f, trends: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Units</Label>
              <Input
                placeholder="%, MB, rpm…"
                value={addItemForm.units}
                onChange={(e) => setAddItemForm((f) => ({ ...f, units: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Textarea
                value={addItemForm.description}
                onChange={(e) => setAddItemForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddItemOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={addItemSaving || !addItemForm.name.trim() || !addItemForm.key_.trim()}
              onClick={async () => {
                if (!detail) {
                  return;
                }
                setAddItemSaving(true);
                try {
                  await api.addTemplateItem(detail.templateid, {
                    name: addItemForm.name.trim(),
                    key_: addItemForm.key_.trim(),
                    delay: addItemForm.delay || "1m",
                    history: addItemForm.history || "7d",
                    trends: addItemForm.trends || "365d",
                    units: addItemForm.units || undefined,
                    description: addItemForm.description || undefined,
                  });
                  showToast("Item added.", "success");
                  setAddItemOpen(false);
                  void loadTplItems(detail.templateid);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : String(e), "error");
                } finally {
                  setAddItemSaving(false);
                }
              }}
            >
              {addItemSaving ? <Loader2 className="size-4 animate-spin" /> : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editItemTarget} onOpenChange={(v) => !v && setEditItemTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit item</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input
                value={editItemForm.name}
                onChange={(e) => setEditItemForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Key</Label>
              <Input
                value={editItemForm.key_}
                onChange={(e) => setEditItemForm((f) => ({ ...f, key_: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Update interval</Label>
              <Input
                value={editItemForm.delay}
                onChange={(e) => setEditItemForm((f) => ({ ...f, delay: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItemTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!editItemForm.name.trim()}
              onClick={async () => {
                if (!(detail && editItemTarget)) {
                  return;
                }
                try {
                  await api.updateTemplateItem(detail.templateid, editItemTarget.itemid, {
                    name: editItemForm.name.trim(),
                    key_: editItemForm.key_.trim() || undefined,
                    delay: editItemForm.delay.trim() || undefined,
                  });
                  showToast("Item updated.", "success");
                  setEditItemTarget(null);
                  void loadTplItems(detail.templateid);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : String(e), "error");
                }
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!itemDeleteTarget}
        name={itemDeleteTarget?.name ?? ""}
        onConfirm={async () => {
          if (!(detail && itemDeleteTarget)) {
            return;
          }
          try {
            await api.deleteTemplateItem(detail.templateid, itemDeleteTarget.itemid);
            showToast("Item deleted.", "success");
            setItemDeleteTarget(null);
            void loadTplItems(detail.templateid);
          } catch (e) {
            showToast(e instanceof Error ? e.message : String(e), "error");
          }
        }}
        onClose={() => setItemDeleteTarget(null)}
      />

      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={
          deleteTarget
            ? `This action cannot be undone. ${
                deleteTarget.host_count
                  ? `${deleteTarget.host_count} host${deleteTarget.host_count === 1 ? " uses" : "s use"} this template and will lose`
                  : "Hosts that use this template lose"
              } the items, triggers and graphs it provided, along with their collected history.${
                linkedFrom(deleteTarget, templates) > 0
                  ? ` ${linkedFrom(deleteTarget, templates)} other template${linkedFrom(deleteTarget, templates) === 1 ? " links" : "s link"} to it.`
                  : ""
              }`
            : undefined
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
