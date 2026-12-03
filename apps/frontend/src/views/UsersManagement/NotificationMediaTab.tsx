"use client";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import type { UserMediaEntry, ZabbixUserMedia } from "../../app/api/admin";
import { TabHeader } from "../../app/components/TabHeader";
import { SEVERITIES } from "../../app/severity";

type MediaType = {
  mediatypeid: string;
  name: string;
  type: number;
  type_label: string;
  status: number;
};

const ALL_SEVERITIES = 63;
const DEFAULT_PERIOD = "1-7,00:00-24:00";
const SEND_TO_SPLIT = /[,;\n]+/;

// Form-side media row: addresses are one editable string (comma separated for email).
type Row = {
  mediatypeid: string;
  sendto: string;
  enabled: boolean;
  severity: number;
  period: string;
};

const toRow = (m: UserMediaEntry): Row => ({
  mediatypeid: m.mediatypeid,
  sendto: m.sendto.join(", "),
  enabled: m.active === 0,
  severity: m.severity,
  period: m.period,
});

const toEntry = (r: Row): UserMediaEntry => ({
  mediatypeid: r.mediatypeid,
  sendto: r.sendto
    .split(SEND_TO_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean),
  active: r.enabled ? 0 : 1,
  severity: r.severity,
  period: r.period.trim() || DEFAULT_PERIOD,
});

const SEND_TO_HINT: Record<number, string> = {
  0: "name@company.com — separate several addresses with commas",
  1: "Path or name the script receives",
  2: "Phone number",
  4: "As the media type expects — often @username or #channel for chat",
};

const SeverityChips = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {SEVERITIES.map((s) => {
      const bit = 1 << s.value;
      const on = (value & bit) !== 0;
      return (
        <button
          key={s.value}
          type="button"
          aria-pressed={on}
          onClick={() => onChange(on ? value & ~bit : value | bit)}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
            on ? "border-border-strong text-text" : "border-border text-text-faint line-through",
          )}
        >
          <span
            className="size-2 rounded-full"
            style={{
              backgroundColor: on ? s.color : "transparent",
              border: `1px solid ${s.color}`,
            }}
          />
          {s.label}
        </button>
      );
    })}
  </div>
);

const MediaRow = ({
  row,
  mediaTypes,
  onChange,
  onRemove,
}: {
  row: Row;
  mediaTypes: MediaType[];
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) => {
  const enabledId = useId();
  const type = mediaTypes.find((t) => t.mediatypeid === row.mediatypeid);
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-border p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <Label className="text-xs text-text-muted">Channel</Label>
          <Select value={row.mediatypeid} onValueChange={(v) => onChange({ mediatypeid: v })}>
            <SelectTrigger aria-label="Media type">
              <SelectValue placeholder="Choose a media type" />
            </SelectTrigger>
            <SelectContent>
              {mediaTypes.map((t) => (
                <SelectItem key={t.mediatypeid} value={t.mediatypeid}>
                  {t.name} · {t.type_label}
                  {t.status === 1 ? " (disabled)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <button
          type="button"
          aria-label="Remove this media"
          onClick={onRemove}
          className="mt-5 shrink-0 cursor-pointer rounded p-1.5 text-text-faint hover:text-danger"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div>
        <Label className="text-xs text-text-muted">Send to</Label>
        <Input
          aria-label="Send to"
          value={row.sendto}
          onChange={(e) => onChange({ sendto: e.target.value })}
          placeholder={type ? (SEND_TO_HINT[type.type] ?? "Recipient") : "Recipient"}
        />
        {type && <p className="mt-1 text-xs text-text-faint">{SEND_TO_HINT[type.type]}</p>}
      </div>
      <div>
        <Label className="text-xs text-text-muted">Send for these severities</Label>
        <SeverityChips value={row.severity} onChange={(severity) => onChange({ severity })} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-sm text-text">
          <Switch
            id={enabledId}
            checked={row.enabled}
            onCheckedChange={(enabled) => onChange({ enabled })}
          />
          <Label htmlFor={enabledId}>Enabled</Label>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-text-muted hover:text-text">Active hours</summary>
          <Input
            aria-label="Active hours"
            className="mt-2 w-[260px]"
            value={row.period}
            onChange={(e) => onChange({ period: e.target.value })}
          />
          <p className="mt-1 text-xs text-text-faint">
            Zabbix format, e.g. 1-5,09:00-18:00 for weekdays office hours. Default is always.
          </p>
        </details>
      </div>
    </div>
  );
};

const MediaDialog = ({
  user,
  mediaTypes,
  onClose,
  onSaved,
  showToast,
}: {
  user: ZabbixUserMedia | null;
  mediaTypes: MediaType[];
  onClose: () => void;
  onSaved: () => void;
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows(user ? user.medias.map(toRow) : []);
  }, [user]);

  const addRow = () =>
    setRows((r) => [
      ...r,
      {
        mediatypeid: mediaTypes[0]?.mediatypeid ?? "",
        sendto: "",
        enabled: true,
        severity: ALL_SEVERITIES,
        period: DEFAULT_PERIOD,
      },
    ]);

  const incomplete = rows.some((r) => !r.mediatypeid || toEntry(r).sendto.length === 0);

  const save = async () => {
    if (!user) {
      return;
    }
    setSaving(true);
    try {
      await api.setUserMedia(user.userid, rows.map(toEntry));
      showToast(`Saved notification media for ${user.display}.`, "success");
      onSaved();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Notification media — {user?.display}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-muted">
            Where Zabbix should reach this person. They only receive messages for the channels and
            severities listed here.
          </p>
          {rows.length === 0 && (
            <p className="rounded-[var(--radius-md)] border border-dashed border-border p-4 text-center text-sm text-text-faint">
              No media yet — this person can't receive any notification.
            </p>
          )}
          {rows.map((r, i) => (
            <MediaRow
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and edited in place
              key={i}
              row={r}
              mediaTypes={mediaTypes}
              onChange={(patch) =>
                setRows((all) => all.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
              }
              onRemove={() => setRows((all) => all.filter((_, idx) => idx !== i))}
            />
          ))}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={addRow}
            disabled={mediaTypes.length === 0}
          >
            <Plus className="size-3.5" />
            Add media
          </Button>
          {mediaTypes.length === 0 && (
            <p className="text-xs text-text-faint">
              There are no media types yet. Create or import one under Alerts → Zabbix actions →
              Delivery first.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving || incomplete}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const NotificationMediaTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [users, setUsers] = useState<ZabbixUserMedia[]>([]);
  const [mediaTypes, setMediaTypes] = useState<MediaType[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyNone, setOnlyNone] = useState(false);
  const [editing, setEditing] = useState<ZabbixUserMedia | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [u, m] = await Promise.all([api.listUserMedia(), api.listMediaTypes()]);
      setUsers(u.users);
      setMediaTypes(m.media_types);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);
  useEffect(() => {
    void load();
  }, [load]);

  const typeName = useMemo(
    () => new Map(mediaTypes.map((t) => [t.mediatypeid, t.name])),
    [mediaTypes],
  );
  const shown = users.filter(
    (u) =>
      (u.display + u.username).toLowerCase().includes(search.toLowerCase()) &&
      (!onlyNone || u.medias.length === 0),
  );
  const withNone = users.filter((u) => u.medias.length === 0).length;

  return (
    <>
      <TabHeader
        title="Notification media"
        description="Where Zabbix sends each person's alerts — an email address, a chat handle or a phone number. Someone with no media here can't receive any notification."
        count={users.length}
        loading={loading}
        actions={
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Refresh"
                onClick={() => void load()}
                disabled={loading}
                className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:opacity-50"
              >
                <RefreshCw className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        }
      />
      <div className="mb-4 flex items-center gap-3">
        <Input
          placeholder="Search people…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <button
          type="button"
          aria-pressed={onlyNone}
          onClick={() => setOnlyNone((v) => !v)}
          className={cn(
            "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
            onlyNone
              ? "border-accent bg-accent-soft text-accent"
              : "border-border text-text-muted hover:bg-surface-raised",
          )}
        >
          Without media ({withNone})
        </button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Person</TableHead>
            <TableHead>Reachable via</TableHead>
            <TableHead className="w-[80px]">Edit</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={3} className="py-6 text-center text-sm text-text-faint">
                {users.length === 0 ? "No Zabbix users found." : "Nobody matches."}
              </TableCell>
            </TableRow>
          ) : (
            shown.map((u) => (
              <TableRow key={u.userid} onClick={() => setEditing(u)} className="cursor-pointer">
                <TableCell>
                  <p className="text-sm font-medium text-text">{u.display}</p>
                  {u.display !== u.username && (
                    <p className="text-xs text-text-muted">{u.username}</p>
                  )}
                </TableCell>
                <TableCell>
                  {u.medias.length === 0 ? (
                    <span className="text-xs text-warning">No media — can't be notified</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {u.medias.map((m) => (
                        <Badge
                          key={`${m.mediatypeid}-${m.sendto.join()}`}
                          variant={m.active === 0 ? "neutral" : "warning"}
                        >
                          {typeName.get(m.mediatypeid) ?? `Type ${m.mediatypeid}`}:{" "}
                          {m.sendto.join(", ")}
                          {m.active !== 0 && " (off)"}
                        </Badge>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    aria-label={`Edit media for ${u.display}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(u);
                    }}
                    className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                  >
                    <Pencil className="size-[15px]" />
                  </button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <MediaDialog
        user={editing}
        mediaTypes={mediaTypes}
        onClose={() => setEditing(null)}
        onSaved={() => void load()}
        showToast={showToast}
      />
    </>
  );
};
